import { UserRole } from "@prisma/client";
import { Router } from "express";
import type { AuthenticatedRequest } from "../auth/types";
import { availabilityService } from "../availability/service";
import { sendAvailabilityError } from "../availability/routes";
import { requireBookingRole, requireBookingUser, type BookingUser } from "./auth";
import { BookingError, cancelBooking, createBooking, decideBooking, expireAndCompleteBookings, getAvailability, getBooking, listBookings } from "./service";

const router = Router();
export const availabilityRouter = Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sendError(res: import("express").Response, error: unknown) {
  if (error instanceof BookingError) return res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
  if (error instanceof Error && "code" in error && error.code === "P2002") return res.status(409).json({ success: false, error: { code: "REQUEST_CONFLICT", message: "This booking request has already been submitted." } });
  return res.status(500).json({ success: false, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } });
}
function parseDate(value: unknown) { return typeof value === "string" && value.length < 40 && !Number.isNaN(Date.parse(value)) ? new Date(value) : null; }
const MAX_EXTRA_IDS = 20;
/** null = not a valid list; an absent value means no optional extras were chosen. */
function parseExtraIds(value: unknown): string[] | null {
  if (value === undefined || value === "") return [];
  const ids: unknown = typeof value === "string" ? value.split(",") : value;
  return Array.isArray(ids) && ids.length <= MAX_EXTRA_IDS && ids.every((id) => typeof id === "string" && uuidPattern.test(id)) ? ids : null;
}
function pathId(value: string | string[]) { return typeof value === "string" ? value : ""; }
function providerOnly(_req: AuthenticatedRequest, res: import("express").Response, next: import("express").NextFunction) {
  const user = res.locals.bookingUser as BookingUser | undefined;
  if (!user?.roles.includes(UserRole.PROVIDER) || user.providerProfile?.verificationStatus !== "VERIFIED") return res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "A verified provider account is required." } });
  return next();
}

availabilityRouter.get("/:listingId/availability", async (req, res) => {
  const startAt = parseDate(req.query.startAt); const endAt = parseDate(req.query.endAt);
  const listingId = pathId(req.params.listingId);
  const guestCount = req.query.guestCount === undefined ? 1 : Number(req.query.guestCount);
  const extraChargeIds = parseExtraIds(req.query.extraChargeIds);
  if (!uuidPattern.test(listingId) || !startAt || !endAt || !Number.isInteger(guestCount) || guestCount < 1 || !extraChargeIds) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A valid listing ID, startAt and endAt are required; guestCount must be a positive integer and extraChargeIds a list of IDs." } });
  try { return res.json({ success: true, data: await getAvailability({ listingId, startAt, endAt, guestCount, extraChargeIds }) }); }
  catch (error) { return sendError(res, error); }
});

router.use(requireBookingUser);

router.post("/", requireBookingRole(UserRole.CUSTOMER), async (req, res) => {
  const { listingId, startAt: rawStartAt, endAt: rawEndAt, guestCount, extraChargeIds: rawExtraIds } = req.body ?? {};
  const extraChargeIds = parseExtraIds(rawExtraIds);
  const startAt = parseDate(rawStartAt); const endAt = parseDate(rawEndAt);
  if (typeof listingId !== "string" || !uuidPattern.test(listingId) || !startAt || !endAt || !Number.isInteger(guestCount) || guestCount < 1 || !extraChargeIds) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "listingId, ISO dates and a positive integer guestCount are required; extraChargeIds must be a list of IDs." } });
  try {
    const data = await createBooking(res.locals.bookingUser as BookingUser, { listingId, startAt, endAt, guestCount, extraChargeIds }, req.get("Idempotency-Key"));
    return res.status(201).json({ success: true, data });
  } catch (error) { return sendError(res, error); }
});

router.get("/provider", providerOnly, async (_req, res) => {
  try { return res.json({ success: true, data: await listBookings(res.locals.bookingUser as BookingUser, true) }); }
  catch (error) { return sendError(res, error); }
});
router.get("/", async (_req, res) => {
  try { return res.json({ success: true, data: await listBookings(res.locals.bookingUser as BookingUser) }); }
  catch (error) { return sendError(res, error); }
});

router.get("/:id/calendar.ics", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id)) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A valid booking ID is required." } });
  try {
    const file = await availabilityService.getBookingIcs(res.locals.bookingUser as BookingUser, id);
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(file.text);
  } catch (error) { return sendAvailabilityError(res, error); }
});

router.get("/:id", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id)) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A valid booking ID is required." } });
  try { return res.json({ success: true, data: await getBooking(res.locals.bookingUser as BookingUser, id) }); }
  catch (error) { return sendError(res, error); }
});

router.post("/:id/cancellations", requireBookingRole(UserRole.CUSTOMER), async (req, res) => {
  const id = pathId(req.params.id); const reason = req.body?.reason;
  if (!uuidPattern.test(id) || (reason !== undefined && (typeof reason !== "string" || reason.length > 1000))) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A valid booking ID and reason of at most 1000 characters are required." } });
  try { return res.json({ success: true, data: await cancelBooking(res.locals.bookingUser as BookingUser, id, typeof reason === "string" ? reason.trim() || undefined : undefined) }); }
  catch (error) { return sendError(res, error); }
});

async function providerDecision(req: AuthenticatedRequest, res: import("express").Response, decision: "approve" | "reject") {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id)) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A valid booking ID is required." } });
  try { return res.json({ success: true, data: await decideBooking(res.locals.bookingUser as BookingUser, id, decision) }); }
  catch (error) { return sendError(res, error); }
}
router.post("/:id/approve", providerOnly, (req, res) => providerDecision(req, res, "approve"));
router.post("/:id/reject", providerOnly, (req, res) => providerDecision(req, res, "reject"));

export async function runBookingLifecycle() { await expireAndCompleteBookings(); }
export default router;
