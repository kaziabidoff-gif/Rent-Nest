import { BookingStatus, NotificationType, type Prisma } from "@prisma/client";

/** Ends unpaid stay and venue holds whose time is up, which opens their dates again. */
export async function expireStayHolds(
  tx: Prisma.TransactionClient,
  now: Date,
  where: Prisma.BookingWhereInput = {},
) {
  const overdue: Prisma.BookingWhereInput = {
    sessionId: null,
    status: BookingStatus.AWAITING_PAYMENT,
    expiresAt: { lte: now },
  };
  const holds = await tx.booking.findMany({
    where: { AND: [where, overdue] },
    select: {
      id: true,
      customerId: true,
      instant: true,
      listing: { select: { title: true, provider: { select: { userId: true } } } },
    },
  });
  for (const hold of holds) {
    const changed = await tx.booking.updateMany({
      where: { id: hold.id, ...overdue },
      data: { status: BookingStatus.EXPIRED, expiresAt: null },
    });
    if (!changed.count) continue;
    // A host who never heard of an instant hold is not told that it ended.
    const people = hold.instant
      ? [hold.customerId]
      : [hold.customerId, hold.listing.provider.userId];
    await tx.notification.createMany({
      data: people.map((userId) => ({
        userId,
        title: "Payment time ran out",
        message: `${hold.listing.title} was not paid for in time, so the dates are open again.`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: hold.id,
      })),
    });
  }
}
