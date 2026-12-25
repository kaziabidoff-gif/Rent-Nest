import { Router, type RequestHandler, type Response } from "express";
import { rateLimit } from "../../core/rate-limit";
import { requireBookingUser, type BookingUser } from "../auth/auth.require-user";
import { dateKeyOf } from "./availability.dhaka-time";
import { AvailabilityError } from "./availability.errors";
import { availabilityService, type AvailabilityService } from "./availability.service";
import { parseBlockedPeriod, parseWeeklyHours } from "./availability.validation";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function one(value: unknown): string {
  return typeof value === "string"
    ? value
    : Array.isArray(value) && typeof value[0] === "string"
      ? value[0]
      : "";
}

export function sendAvailabilityError(res: Response, error: unknown) {
  if (error instanceof AvailabilityError)
    return res.status(error.status).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
  console.error("[AVAILABILITY] unexpected error:", error instanceof Error ? error.message : error);
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}

function badRequest(res: Response, message: string, details?: unknown) {
  return res.status(400).json({
    success: false,
    error: { code: "VALIDATION_ERROR", message, ...(details ? { details } : {}) },
  });
}

/** Public calendar/slot reads, mounted at /api/v1/listings. Availability must be fresh, so nothing is cached. */
export function createPublicAvailabilityRouter(service: AvailabilityService = availabilityService) {
  const router = Router();
  // Per-route (not router.use) so unrelated /listings paths that fall through to this router are not counted.
  const publicRead: RequestHandler[] = [
    rateLimit({ windowMs: 60_000, max: 90 }),
    (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
  ];

  router.get("/:listingId/calendar", ...publicRead, async (req, res) => {
    const listingId = one(req.params.listingId);
    if (!uuidPattern.test(listingId)) return badRequest(res, "A valid listing ID is required.");
    const month = one(req.query.month) || dateKeyOf(new Date()).slice(0, 7);
    const span = req.query.span === undefined ? 1 : Number(one(req.query.span));
    try {
      return res.json({ success: true, data: await service.getCalendar(listingId, month, span) });
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });

  router.get("/:listingId/slots", ...publicRead, async (req, res) => {
    const listingId = one(req.params.listingId);
    if (!uuidPattern.test(listingId)) return badRequest(res, "A valid listing ID is required.");
    try {
      return res.json({
        success: true,
        data: await service.getSlots(listingId, one(req.query.date)),
      });
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });
  return router;
}

/** Host-side management, mounted at /api/v1/provider. Every route needs a signed-in application user. */
export function createProviderAvailabilityRouter(
  service: AvailabilityService = availabilityService,
  authenticate: RequestHandler = requireBookingUser,
) {
  const router = Router();
  // Per-route (not router.use): this router shares the /api/v1/provider prefix with the existing listing routes,
  // which have their own authentication and must not be affected.
  const userOf = (res: Response) => res.locals.bookingUser as BookingUser;

  router.get("/availability/agenda", authenticate, async (req, res) => {
    const listingId = one(req.query.listingId);
    if (listingId && !uuidPattern.test(listingId))
      return badRequest(res, "listingId must be a valid ID.");
    try {
      return res.json({
        success: true,
        data: await service.getAgenda(
          userOf(res),
          one(req.query.month) || dateKeyOf(new Date()).slice(0, 7),
          listingId || undefined,
        ),
      });
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });

  router.get("/listings/:id/availability", authenticate, async (req, res) => {
    const id = one(req.params.id);
    if (!uuidPattern.test(id))
      return res.status(404).json({
        success: false,
        error: { code: "LISTING_NOT_FOUND", message: "Listing not found." },
      });
    try {
      return res.json({
        success: true,
        data: await service.getProviderAvailability(userOf(res), id),
      });
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });

  router.put("/listings/:id/availability/weekly", authenticate, async (req, res) => {
    const id = one(req.params.id);
    if (!uuidPattern.test(id))
      return res.status(404).json({
        success: false,
        error: { code: "LISTING_NOT_FOUND", message: "Listing not found." },
      });
    const parsed = parseWeeklyHours(req.body);
    if (!parsed.data) return badRequest(res, "Check the weekly hours.", parsed.errors);
    try {
      return res.json({
        success: true,
        data: await service.setWeeklyHours(userOf(res), id, parsed.data),
      });
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });

  router.post("/listings/:id/availability/blocked", authenticate, async (req, res) => {
    const id = one(req.params.id);
    if (!uuidPattern.test(id))
      return res.status(404).json({
        success: false,
        error: { code: "LISTING_NOT_FOUND", message: "Listing not found." },
      });
    const parsed = parseBlockedPeriod(req.body);
    if (!parsed.data) return badRequest(res, "Check the blocked period.", parsed.errors);
    try {
      return res.status(201).json({
        success: true,
        data: await service.addBlockedPeriod(userOf(res), id, parsed.data),
      });
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });

  router.delete("/listings/:id/availability/blocked/:blockId", authenticate, async (req, res) => {
    const id = one(req.params.id);
    const blockId = one(req.params.blockId);
    if (!uuidPattern.test(id) || !uuidPattern.test(blockId))
      return res.status(404).json({
        success: false,
        error: { code: "BLOCK_NOT_FOUND", message: "Blocked period not found." },
      });
    try {
      await service.removeBlockedPeriod(userOf(res), id, blockId);
      return res.status(204).end();
    } catch (error) {
      return sendAvailabilityError(res, error);
    }
  });
  return router;
}
