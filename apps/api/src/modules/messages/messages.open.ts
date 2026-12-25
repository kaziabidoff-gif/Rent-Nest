import { BookingStatus, ListingType } from "@prisma/client";
import { prisma } from "../../core/db";

export const CONFIRMED_STATUSES = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

type Pair = {
  id: string;
  guestId: string;
  listingId: string;
  listing: { listingType: ListingType };
};

/**
 * Which of these conversations may show contact details. A long-term home needs both people to have
 * agreed; everything else needs a confirmed booking, so cancelling closes contacts again.
 */
export async function openConversationIds(conversations: Pair[]): Promise<Set<string>> {
  if (!conversations.length) return new Set();
  const longTerm = conversations.filter((c) => c.listing.listingType === ListingType.LONG_TERM);
  const bookable = conversations.filter((c) => c.listing.listingType !== ListingType.LONG_TERM);
  const shares = longTerm.length
    ? await prisma.contactShare.findMany({
        where: { conversationId: { in: longTerm.map((c) => c.id) }, accepted: true },
        select: { conversationId: true },
      })
    : [];
  const bookings = bookable.length
    ? await prisma.booking.findMany({
        where: {
          status: { in: CONFIRMED_STATUSES },
          OR: bookable.map((c) => ({ customerId: c.guestId, listingId: c.listingId })),
        },
        select: { customerId: true, listingId: true },
      })
    : [];
  const booked = new Set(bookings.map((b) => `${b.customerId}:${b.listingId}`));
  return new Set([
    ...shares.map((share) => share.conversationId),
    ...bookable.filter((c) => booked.has(`${c.guestId}:${c.listingId}`)).map((c) => c.id),
  ]);
}

export async function contactsOpen(conversation: Pair) {
  return (await openConversationIds([conversation])).has(conversation.id);
}
