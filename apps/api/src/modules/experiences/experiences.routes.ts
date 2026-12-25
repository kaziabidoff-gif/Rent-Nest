import { UserRole } from "@prisma/client";
import { Router } from "express";
import { screenFields } from "../../core/screen-fields";
import { isUuid } from "../../core/uuid";
import {
  requireBookingRole,
  requireBookingUser,
  type BookingUser,
} from "../auth/auth.require-user";
import { parseDate, parseExtraIds, sendError } from "../bookings/bookings.http";
import { BookingError } from "../bookings/bookings.service";
import { confirmWithoutPayment, simulatedPaymentsOn } from "../payments/payments.simulated";
import { checkIn, completeByGuest } from "./experiences.tickets";
import { rateLimit } from "../../core/rate-limit";
import {
  cancelSession,
  checkSeats,
  holdSeats,
  listHostSessions,
  type SeatRequest,
} from "./experiences.session-service";

/** Mounted under /listings: the public seat and price check. */
export const seatCheckRouter = Router();
/** Mounted under /bookings: hold and confirm seats. */
export const seatBookingRouter = Router();
/** Mounted under /provider/sessions: the host's view. */
export const hostSessionRouter = Router();

function parseSeatRequest(
  listingId: unknown,
  startAt: unknown,
  guestCount: unknown,
  extras: unknown,
): SeatRequest {
  const start = parseDate(startAt);
  const extraChargeIds = parseExtraIds(extras);
  if (
    typeof listingId !== "string" ||
    !isUuid(listingId) ||
    !start ||
    !Number.isInteger(guestCount) ||
    (guestCount as number) < 1 ||
    !extraChargeIds
  )
    throw new BookingError(
      400,
      "VALIDATION_ERROR",
      "listingId, an ISO startAt and a positive whole guestCount are required; extraChargeIds must be a list of IDs.",
    );
  return { listingId, startAt: start, guestCount: guestCount as number, extraChargeIds };
}
function pathId(value: unknown): string {
  if (typeof value !== "string" || !isUuid(value))
    throw new BookingError(400, "VALIDATION_ERROR", "A valid ID is required.");
  return value;
}

seatCheckRouter.get("/:listingId/seats", async (req, res) => {
  try {
    const { startAt, guestCount, extraChargeIds } = req.query;
    return res.json({
      success: true,
      data: await checkSeats(
        parseSeatRequest(req.params.listingId, startAt, Number(guestCount ?? 1), extraChargeIds),
      ),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

seatBookingRouter.post(
  "/seats",
  requireBookingUser,
  requireBookingRole(UserRole.CUSTOMER),
  async (req, res) => {
    try {
      const { listingId, startAt, guestCount, extraChargeIds } = req.body ?? {};
      const booking = await holdSeats(
        res.locals.bookingUser as BookingUser,
        parseSeatRequest(listingId, startAt, guestCount, extraChargeIds),
        req.get("Idempotency-Key"),
      );
      return res
        .status(201)
        .json({ success: true, data: { ...booking, simulatedPayment: simulatedPaymentsOn() } });
    } catch (error) {
      return sendError(res, error);
    }
  },
);

seatBookingRouter.post(
  "/:id/confirm-simulated",
  requireBookingUser,
  requireBookingRole(UserRole.CUSTOMER),
  async (req, res) => {
    try {
      return res.json({
        success: true,
        data: await confirmWithoutPayment(
          res.locals.bookingUser as BookingUser,
          pathId(req.params.id),
        ),
      });
    } catch (error) {
      return sendError(res, error);
    }
  },
);

seatBookingRouter.post(
  "/:id/complete",
  requireBookingUser,
  requireBookingRole(UserRole.CUSTOMER),
  async (req, res) => {
    try {
      return res.json({
        success: true,
        data: await completeByGuest(res.locals.bookingUser as BookingUser, pathId(req.params.id)),
      });
    } catch (error) {
      return sendError(res, error);
    }
  },
);

/** Mounted under /provider/check-ins. */
export const checkInRouter = Router();
checkInRouter.post(
  "/",
  rateLimit({ windowMs: 60_000, max: 60 }),
  requireBookingUser,
  async (req, res) => {
    try {
      const { code, sessionId } = req.body ?? {};
      if (
        typeof code !== "string" ||
        code.length > 40 ||
        (sessionId !== undefined && (typeof sessionId !== "string" || !isUuid(sessionId)))
      )
        throw new BookingError(400, "VALIDATION_ERROR", "A ticket code is required.");
      return res.json({
        success: true,
        data: await checkIn(res.locals.bookingUser as BookingUser, code, sessionId),
      });
    } catch (error) {
      return sendError(res, error);
    }
  },
);

hostSessionRouter.use(requireBookingUser);
hostSessionRouter.get("/", async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listHostSessions(res.locals.bookingUser as BookingUser),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
hostSessionRouter.post("/:id/cancel", screenFields("CANCEL_REASON", "reason"), async (req, res) => {
  try {
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (reason.length < 3 || reason.length > 500)
      throw new BookingError(
        400,
        "VALIDATION_ERROR",
        "Tell your guests why, in 3 to 500 characters.",
      );
    return res.json({
      success: true,
      data: await cancelSession(
        res.locals.bookingUser as BookingUser,
        pathId(req.params.id),
        reason,
      ),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
