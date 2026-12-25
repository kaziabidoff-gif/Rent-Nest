import { BookingStatus, NotificationType, type Prisma } from "@prisma/client";
import { issueStayTicket } from "../experiences/experiences.tickets";
import { statusProblem, type Claim } from "../payments/payments.sections";
import { expireStayHolds } from "./bookings.holds";
import type { BookingResult } from "./bookings.service";

type Period = { id: string; listingId: string; startAt: Date; endAt: Date };

/** Why a stay or venue can no longer be given to the guest who booked it, or null. */
export async function findStayProblem(
  db: Prisma.TransactionClient,
  booking: Period,
  now: Date,
): Promise<string | null> {
  if (booking.startAt <= now) return "This time has already started.";
  const overlapping = {
    listingId: booking.listingId,
    startAt: { lt: booking.endAt },
    endAt: { gt: booking.startAt },
  };
  const open = await db.listing.count({
    where: {
      id: booking.listingId,
      status: "PUBLISHED",
      provider: { verificationStatus: "VERIFIED" },
    },
  });
  if (!open) return "This listing is no longer taking bookings.";
  if (await db.blockedPeriod.count({ where: overlapping }))
    return "The host has closed these dates.";
  const taken = await db.booking.count({
    where: {
      ...overlapping,
      id: { not: booking.id },
      OR: [
        { status: { in: [BookingStatus.PENDING_PROVIDER, BookingStatus.CONFIRMED] } },
        { status: BookingStatus.AWAITING_PAYMENT, expiresAt: { gt: now } },
      ],
    },
  });
  return taken ? "Someone else has these dates now." : null;
}

/** Stays and venues as the payments module sees them. */
export async function claimStays(
  tx: Prisma.TransactionClient,
  bookings: BookingResult[],
  now: Date,
): Promise<Claim> {
  // Payments for one listing take turns, so the same dates cannot be given twice.
  for (const listingId of [...new Set(bookings.map((booking) => booking.listingId))].sort()) {
    await tx.$queryRaw`SELECT id FROM listings WHERE id = ${listingId}::uuid FOR UPDATE`;
    await expireStayHolds(tx, now, {
      listingId,
      id: { notIn: bookings.map((booking) => booking.id) },
    });
  }
  const current = await tx.booking.findMany({
    where: { id: { in: bookings.map((booking) => booking.id) } },
  });
  for (const booking of current) {
    const problem = statusProblem(booking.status) ?? (await findStayProblem(tx, booking, now));
    if (problem) return { problem };
  }
  return {
    async confirm() {
      for (const booking of bookings) {
        const changed = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: { in: [BookingStatus.AWAITING_PAYMENT, BookingStatus.EXPIRED] },
          },
          data: { status: BookingStatus.CONFIRMED, expiresAt: null },
        });
        if (!changed.count) throw new Error("The booking changed while it was being paid for.");
        await announceStayConfirmed(tx, booking);
      }
    },
  };
}

async function announceStayConfirmed(tx: Prisma.TransactionClient, booking: BookingResult) {
  const about = {
    notificationType: NotificationType.BOOKING,
    relatedEntityType: "BOOKING",
    relatedEntityId: booking.id,
  };
  await issueStayTicket(tx, booking.id);
  await tx.notification.createMany({
    data: [
      {
        userId: booking.customerId,
        title: "Booking confirmed",
        message: `Your booking of ${booking.listing.title} is confirmed.`,
        ...about,
      },
      {
        userId: booking.listing.provider.userId,
        title: "Booking paid",
        message: `A guest paid for ${booking.listing.title}. The dates are booked.`,
        ...about,
      },
    ],
  });
}
