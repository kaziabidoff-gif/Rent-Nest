import { BookingStatus } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { claimStays } from "../bookings/bookings.payment";
import { bookingInclude, BookingError, serialize } from "../bookings/bookings.service";
import { claimSeats } from "../experiences/experiences.payment";
import { SEAT_TRANSACTION } from "../experiences/experiences.seats";

/** Prototype stand-in for a payment. Off unless SIMULATED_PAYMENTS=true, so a real deployment never gives bookings away. */
export const simulatedPaymentsOn = () => process.env.SIMULATED_PAYMENTS === "true";

export async function confirmWithoutPayment(user: BookingUser, bookingId: string) {
  if (!simulatedPaymentsOn())
    throw new BookingError(
      503,
      "PAYMENTS_NOT_CONFIGURED",
      "Payments are not set up yet, so this booking cannot be confirmed.",
    );
  const find = () =>
    prisma.booking.findFirst({
      where: { id: bookingId, customerId: user.id },
      include: bookingInclude,
    });
  const booking = await find();
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (booking.status === BookingStatus.CONFIRMED) return serialize(booking);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const claim = booking.sessionId ? claimSeats : claimStays;
    const answer = await claim(tx, [booking], now);
    // Only a hold that is still running can be confirmed without money.
    const held = await tx.booking.count({
      where: { id: bookingId, status: BookingStatus.AWAITING_PAYMENT, expiresAt: { gt: now } },
    });
    if ("problem" in answer || !held)
      throw new BookingError(
        409,
        "HOLD_EXPIRED",
        "This booking is no longer held for you. Book again.",
      );
    await answer.confirm();
  }, SEAT_TRANSACTION);
  return serialize((await find())!);
}
