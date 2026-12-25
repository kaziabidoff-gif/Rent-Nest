import { BookingStatus, NotificationType, Prisma } from "@prisma/client";
import { prisma } from "../../core/db";

/**
 * Seat counting for experience sessions. Every change to `seats_taken` happens in a transaction that has first
 * locked the session row, so guests booking the same session take turns and the count cannot be lost or oversold.
 */
type Tx = Prisma.TransactionClient;

/** How long unpaid seats are kept for a guest. */
export const HOLD_MINUTES = 10;
/** Room for a queue of guests waiting on one popular session. */
export const SEAT_TRANSACTION = { maxWait: 15_000, timeout: 15_000 } as const;

export async function lockSession(tx: Tx, sessionId: string) {
  await tx.$queryRaw`SELECT id FROM experience_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
}

/** Takes seats if enough are left and booking is still open. The session must be locked. */
export async function takeSeats(tx: Tx, sessionId: string, guests: number): Promise<boolean> {
  const changed =
    await tx.$executeRaw`UPDATE experience_sessions SET seats_taken = seats_taken + ${guests}, updated_at = now() WHERE id = ${sessionId}::uuid AND cancelled_at IS NULL AND seats_taken + ${guests} <= capacity`;
  return changed === 1;
}

export async function returnSeats(tx: Tx, sessionId: string, guests: number) {
  await tx.experienceSession.update({
    where: { id: sessionId },
    data: { seatsTaken: { decrement: guests } },
  });
}

/** Ends the unpaid holds of one session whose time is up and gives their seats back. The session must be locked. */
export async function expireSessionHolds(tx: Tx, sessionId: string, now: Date) {
  const holds = await tx.booking.findMany({
    where: { sessionId, status: BookingStatus.AWAITING_PAYMENT, expiresAt: { lte: now } },
    select: { id: true, customerId: true, guestCount: true, listing: { select: { title: true } } },
  });
  if (!holds.length) return;
  await tx.booking.updateMany({
    where: { id: { in: holds.map((hold) => hold.id) } },
    data: { status: BookingStatus.EXPIRED, expiresAt: null },
  });
  await returnSeats(
    tx,
    sessionId,
    holds.reduce((sum, hold) => sum + hold.guestCount, 0),
  );
  await tx.notification.createMany({
    data: holds.map((hold) => ({
      userId: hold.customerId,
      title: "Your seats were released",
      message: `The seats held for ${hold.listing.title} were not confirmed in time.`,
      notificationType: NotificationType.BOOKING,
      relatedEntityType: "BOOKING",
      relatedEntityId: hold.id,
    })),
  });
}

/** Clears every overdue hold; runs on the booking timer. */
export async function expireHolds(now: Date) {
  const due = await prisma.booking.findMany({
    where: {
      status: BookingStatus.AWAITING_PAYMENT,
      sessionId: { not: null },
      expiresAt: { lte: now },
    },
    distinct: ["sessionId"],
    select: { sessionId: true },
  });
  for (const { sessionId } of due) {
    if (!sessionId) continue;
    await prisma.$transaction(async (tx) => {
      await lockSession(tx, sessionId);
      await expireSessionHolds(tx, sessionId, now);
    }, SEAT_TRANSACTION);
  }
}

export type SessionSeats = {
  startAt: Date;
  endAt: Date;
  seatsLeft: number;
  seatsTaken: number;
  cancelled: boolean;
};

/** Seats of the sessions people already booked in a period. Holds that ran out count as free even before the timer clears them. */
export async function sessionSeatsBetween(
  db: Pick<Tx, "experienceSession">,
  listing: { id: string; maxGuests: number },
  from: Date,
  to: Date,
  now: Date,
): Promise<SessionSeats[]> {
  const sessions = await db.experienceSession.findMany({
    where: { listingId: listing.id, startAt: { lt: to }, endAt: { gt: from } },
    include: {
      bookings: {
        where: { status: BookingStatus.AWAITING_PAYMENT, expiresAt: { lte: now } },
        select: { guestCount: true },
      },
    },
  });
  return sessions.map((session) => {
    const seatsTaken =
      session.seatsTaken - session.bookings.reduce((sum, hold) => sum + hold.guestCount, 0);
    return {
      startAt: session.startAt,
      endAt: session.endAt,
      seatsTaken,
      seatsLeft: Math.max(0, listing.maxGuests - seatsTaken),
      cancelled: session.cancelledAt !== null,
    };
  });
}
