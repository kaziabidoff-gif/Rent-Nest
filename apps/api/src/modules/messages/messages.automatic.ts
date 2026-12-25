import { BookingStatus, MessageType, Prisma } from "@prisma/client";
import { prisma } from "../../core/db";
import { addToChat } from "./messages.deliver";

const HOUR_MS = 60 * 60_000;
const RECENT_MS = 48 * HOUR_MS;

const TEXT = {
  confirmed: "Your booking is confirmed.",
  dayBefore: "Reminder: your booking is within the next 24 hours.",
  cancelled: "This booking was cancelled.",
};
type BookingEvent = keyof typeof TEXT;

const bookingSelect = {
  id: true,
  startAt: true,
  customerId: true,
  listingId: true,
  listing: { select: { provider: { select: { userId: true } } } },
} satisfies Prisma.BookingSelect;

async function dueEvents(now: Date) {
  const recent = { gt: new Date(now.getTime() - RECENT_MS) };
  const find = (where: Prisma.BookingWhereInput) =>
    prisma.booking.findMany({ where, select: bookingSelect, take: 500 });
  const [confirmed, soon, cancelled] = await Promise.all([
    find({ status: BookingStatus.CONFIRMED, updatedAt: recent }),
    find({
      status: BookingStatus.CONFIRMED,
      startAt: { gt: now, lte: new Date(now.getTime() + 24 * HOUR_MS) },
    }),
    find({ status: BookingStatus.CANCELLED, updatedAt: recent, cancellations: { some: {} } }),
  ]);
  const events = (kind: BookingEvent, bookings: typeof confirmed) =>
    bookings.map((booking) => ({ kind, booking, key: `${kind}:${booking.id}` }));
  return [
    ...events("confirmed", confirmed),
    ...events("dayBefore", soon),
    ...events("cancelled", cancelled),
  ];
}

/** Run by the server every minute. The unique event key means each message is posted once. */
export async function postBookingMessages(now = new Date()) {
  const due = await dueEvents(now);
  if (!due.length) return;
  const posted = await prisma.message.findMany({
    where: { eventKey: { in: due.map((event) => event.key) } },
    select: { eventKey: true },
  });
  const done = new Set(posted.map((message) => message.eventKey));
  for (const { kind, booking, key } of due.filter((event) => !done.has(event.key))) {
    const pair = {
      guestId: booking.customerId,
      hostId: booking.listing.provider.userId,
      listingId: booking.listingId,
    };
    try {
      await prisma.$transaction((tx) =>
        addToChat(tx, pair, {
          senderId: null,
          type: MessageType.AUTOMATIC,
          message: TEXT[kind],
          eventKey: key,
          eventAt: booking.startAt,
        }),
      );
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"))
        throw error;
    }
  }
}
