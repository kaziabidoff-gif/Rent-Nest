import type { Prisma } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { MessageError } from "./messages.errors";

export const personSelect = {
  id: true,
  firstName: true,
  lastName: true,
  profileImageUrl: true,
  phone: true,
  email: true,
} satisfies Prisma.UserSelect;

export const conversationInclude = {
  listing: {
    select: {
      id: true,
      title: true,
      area: true,
      city: true,
      price: true,
      currency: true,
      listingType: true,
      longTermDetails: { select: { availableFrom: true } },
      media: {
        where: { mediaType: "IMAGE", isPending: false },
        orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
        take: 1,
      },
    },
  },
  guest: { select: personSelect },
  host: { select: personSelect },
} satisfies Prisma.ConversationInclude;

export type ConversationRow = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;
export type Side = "guest" | "host";

export const sideOf = (conversation: { guestId: string }, userId: string): Side =>
  conversation.guestId === userId ? "guest" : "host";

/** Only the two people in a conversation get it. Everyone else is told it does not exist. */
export async function findOwnConversation(user: BookingUser, id: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id, OR: [{ guestId: user.id }, { hostId: user.id }] },
    include: conversationInclude,
  });
  if (!conversation)
    throw new MessageError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
  return { conversation, side: sideOf(conversation, user.id) };
}
