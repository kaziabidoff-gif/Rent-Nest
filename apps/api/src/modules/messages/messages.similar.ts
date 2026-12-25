import { ListingStatus, ListingType } from "@prisma/client";
import { prisma } from "../../core/db";
import type { ConversationRow } from "./messages.access";
import { listingPhoto } from "./messages.serialize";

const WAIT_MS = 24 * 60 * 60_000;
const PRICE_RANGE = 0.25;

/** True when the renter has waited a day and the owner has not written back once. */
async function ownerIsSilent(conversation: ConversationRow) {
  const reply = await prisma.message.findFirst({
    where: { conversationId: conversation.id, senderId: conversation.hostId },
    select: { id: true },
  });
  if (reply) return false;
  const first = await prisma.message.findFirst({
    where: { conversationId: conversation.id, senderId: conversation.guestId },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });
  return first !== null && Date.now() - first.createdAt.getTime() > WAIT_MS;
}

export async function similarHomes(conversation: ConversationRow) {
  const { listing } = conversation;
  if (listing.listingType !== ListingType.LONG_TERM) return [];
  if (!(await ownerIsSilent(conversation))) return [];
  const price = Number(listing.price);
  const homes = await prisma.listing.findMany({
    where: {
      id: { not: listing.id },
      listingType: ListingType.LONG_TERM,
      status: ListingStatus.PUBLISHED,
      city: listing.city,
      price: { gte: price * (1 - PRICE_RANGE), lte: price * (1 + PRICE_RANGE) },
    },
    orderBy: { publishedAt: "desc" },
    take: 3,
    select: {
      id: true,
      title: true,
      area: true,
      price: true,
      media: {
        where: { mediaType: "IMAGE", isPending: false },
        orderBy: { isPrimary: "desc" },
        take: 1,
      },
    },
  });
  return Promise.all(
    homes.map(async ({ media, ...home }) => ({
      ...home,
      price: Number(home.price),
      photoUrl: await listingPhoto({ media }),
    })),
  );
}
