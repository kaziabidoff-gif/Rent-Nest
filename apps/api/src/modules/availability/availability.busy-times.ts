import { BookingStatus, VisitStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { sessionSeatsBetween, type SessionSeats } from "../experiences/experiences.seats";
import { VISIT_SLOT_MINUTES } from "./availability.engine-config";
import type { Interval } from "./availability.slots";
import type { LoadedListing } from "./availability.listing-loader";

export const ACTIVE_BOOKINGS: BookingStatus[] = [
  BookingStatus.PENDING_PROVIDER,
  BookingStatus.CONFIRMED,
];
/** Bookings that hold their time: accepted, waiting for the host, or waiting for a payment that is not overdue. */
export const activeBookings = (now: Date): Prisma.BookingWhereInput => ({
  OR: [
    { status: { in: ACTIVE_BOOKINGS } },
    { status: BookingStatus.AWAITING_PAYMENT, expiresAt: { gt: now } },
  ],
});
export const RESERVING_VISITS: VisitStatus[] = [
  VisitStatus.REQUESTED,
  VisitStatus.APPROVED,
  VisitStatus.RESCHEDULE_REQUESTED,
  VisitStatus.RESCHEDULE_PROPOSED,
  VisitStatus.CANCELLATION_REQUESTED,
];
export const VISIT_MS = VISIT_SLOT_MINUTES * 60_000;

function visitIntervals(visits: Array<{ scheduledAt: Date; proposedAt: Date | null }>): Interval[] {
  return visits.flatMap((visit) =>
    [visit.scheduledAt, ...(visit.proposedAt ? [visit.proposedAt] : [])].map((startAt) => ({
      startAt,
      endAt: new Date(startAt.getTime() + VISIT_MS),
    })),
  );
}

/** An experience closes a start time when it is full, called off, or cut across by a session of another length. */
function closedBySeats(sessions: SessionSeats[], durationMinutes: number) {
  const sameLength = (session: SessionSeats) =>
    session.endAt.getTime() - session.startAt.getTime() === durationMinutes * 60_000;
  return {
    bookings: sessions.filter(
      (session) =>
        !session.cancelled &&
        (session.seatsLeft === 0 || (session.seatsTaken > 0 && !sameLength(session))),
    ),
    cancelled: sessions.filter((session) => session.cancelled),
  };
}

/** Everything that already takes time on this listing between two instants. */
export async function intervalsBetween(
  db: PrismaClient,
  listing: LoadedListing,
  from: Date,
  to: Date,
  now: Date,
) {
  if (listing.experienceDetails) {
    const { maxGuests, durationMinutes } = listing.experienceDetails;
    const [sessions, blocks] = await Promise.all([
      sessionSeatsBetween(db, { id: listing.id, maxGuests }, from, to, now),
      db.blockedPeriod.findMany({
        where: { listingId: listing.id, startAt: { lt: to }, endAt: { gt: from } },
        select: { startAt: true, endAt: true },
      }),
    ]);
    const { bookings, cancelled } = closedBySeats(sessions, durationMinutes);
    return {
      bookings: bookings as Interval[],
      blocked: [...blocks, ...cancelled] as Interval[],
      sessions,
    };
  }
  const [bookings, blocks, visits] = await Promise.all([
    db.booking.findMany({
      where: {
        listingId: listing.id,
        ...activeBookings(now),
        startAt: { lt: to },
        endAt: { gt: from },
      },
      select: { startAt: true, endAt: true },
    }),
    db.blockedPeriod.findMany({
      where: { listingId: listing.id, startAt: { lt: to }, endAt: { gt: from } },
      select: { startAt: true, endAt: true },
    }),
    listing.listingType === "LONG_TERM"
      ? db.propertyVisit.findMany({
          where: {
            providerId: listing.provider.userId,
            status: { in: RESERVING_VISITS },
            OR: [
              { scheduledAt: { lt: to, gt: new Date(from.getTime() - VISIT_MS) } },
              { proposedAt: { lt: to, gt: new Date(from.getTime() - VISIT_MS) } },
            ],
          },
          select: { scheduledAt: true, proposedAt: true },
        })
      : Promise.resolve([]),
  ]);
  return {
    bookings: [...bookings, ...visitIntervals(visits)] as Interval[],
    blocked: blocks as Interval[],
    sessions: [] as SessionSeats[],
  };
}
