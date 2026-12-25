import { BookingStatus, type Prisma } from "@prisma/client";
import type { BookingResult } from "../bookings/bookings.service";
import { statusProblem, type Claim } from "../payments/payments.sections";
import { expireSessionHolds, lockSession, takeSeats } from "./experiences.seats";
import { announceConfirmed } from "./experiences.session-service";

/** Experience seats as the payments module sees them. */
export async function claimSeats(
  tx: Prisma.TransactionClient,
  bookings: BookingResult[],
  now: Date,
): Promise<Claim> {
  // One fixed order, so two payments for the same sessions cannot wait for each other.
  for (const sessionId of [
    ...new Set(bookings.flatMap((booking) => booking.sessionId ?? [])),
  ].sort()) {
    await lockSession(tx, sessionId);
    await expireSessionHolds(tx, sessionId, now);
  }
  const current = await tx.booking.findMany({
    where: { id: { in: bookings.map((booking) => booking.id) } },
    include: { session: true },
  });
  /** Seats to take again for holds that already ran out, by session. */
  const needed = new Map<string, number>();
  for (const booking of current) {
    const problem = statusProblem(booking.status);
    if (problem) return { problem };
    if (booking.status === BookingStatus.AWAITING_PAYMENT) continue;
    if (!booking.session || booking.session.cancelledAt || booking.startAt <= now)
      return { problem: "This time is no longer running." };
    const seats = (needed.get(booking.session.id) ?? 0) + booking.guestCount;
    if (booking.session.seatsTaken + seats > booking.session.capacity)
      return {
        problem: "The payment arrived after the seats were released, and they are taken now.",
      };
    needed.set(booking.session.id, seats);
  }
  return {
    async confirm() {
      for (const [sessionId, seats] of needed)
        if (!(await takeSeats(tx, sessionId, seats)))
          throw new Error("Seats changed while their session was locked.");
      for (const booking of bookings) {
        await confirmBooking(tx, booking.id);
        await announceConfirmed(tx, booking);
      }
    },
  };
}

/** Refuses to revive a booking somebody cancelled in the meantime; the whole payment is then retried. */
async function confirmBooking(tx: Prisma.TransactionClient, id: string) {
  const changed = await tx.booking.updateMany({
    where: { id, status: { in: [BookingStatus.AWAITING_PAYMENT, BookingStatus.EXPIRED] } },
    data: { status: BookingStatus.CONFIRMED, expiresAt: null },
  });
  if (!changed.count) throw new Error("The booking changed while it was being paid for.");
}
