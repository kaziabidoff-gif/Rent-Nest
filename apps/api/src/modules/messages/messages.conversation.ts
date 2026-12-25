import { VisitStatus } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { findOwnConversation, type ConversationRow } from "./messages.access";
import { isBlocked } from "./messages.blocks";
import { contactState } from "./messages.contacts";
import { currentBooking, currentVisit, nextStep } from "./messages.next-step";
import { contactsOpen } from "./messages.open";
import { openInquiry } from "./messages.send";
import { listingPhoto, serializeMessage, shownName } from "./messages.serialize";
import { similarHomes } from "./messages.similar";

export async function getConversation(user: BookingUser, id: string) {
  const { conversation, side } = await findOwnConversation(user, id);
  const { listing } = conversation;
  const open = await contactsOpen(conversation);
  const [booking, visit, inquiry, blockedByMe, blocked] = await Promise.all([
    currentBooking(conversation),
    currentVisit(conversation),
    openInquiry(conversation.guestId, conversation.listingId),
    prisma.userBlock.findFirst({
      where: {
        blockerId: user.id,
        blockedId: side === "guest" ? conversation.hostId : conversation.guestId,
      },
    }),
    isBlocked(conversation.guestId, conversation.hostId),
  ]);
  const other = side === "guest" ? conversation.host : conversation.guest;
  return {
    id: conversation.id,
    side,
    other: { name: shownName(other), imageUrl: other.profileImageUrl },
    listing: {
      id: listing.id,
      title: listing.title,
      area: listing.area,
      city: listing.city,
      price: Number(listing.price),
      currency: listing.currency,
      listingType: listing.listingType,
      availableFrom: listing.longTermDetails?.availableFrom ?? null,
      photoUrl: await listingPhoto(listing),
    },
    booking: booking
      ? {
          status: booking.status,
          startAt: booking.startAt,
          guestCount: booking.guestCount,
          sessionId: booking.sessionId,
        }
      : null,
    nextStep: nextStep(side, listing.listingType, booking, visit, inquiry?.id ?? null),
    contacts: await contactState(conversation, side, user.id, open),
    blockedByMe: blockedByMe !== null,
    canSend: !blocked,
    similarHomes: side === "guest" ? await similarHomes(conversation) : [],
  };
}

/** Money talk is ordinary once a visit has happened or a booking is confirmed. */
async function moneyIsSettled(conversation: ConversationRow, open: boolean) {
  if (open) return true;
  const visit = await prisma.propertyVisit.findFirst({
    where: {
      customerId: conversation.guestId,
      inquiry: { listingId: conversation.listingId },
      status: VisitStatus.COMPLETED,
    },
    select: { id: true },
  });
  return visit !== null;
}

export async function listMessages(user: BookingUser, id: string) {
  const { conversation, side } = await findOwnConversation(user, id);
  const open = await contactsOpen(conversation);
  const settled = await moneyIsSettled(conversation, open);
  const newest = await prisma.message.findMany({
    where: { conversationId: id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return {
    otherReadAt: side === "guest" ? conversation.hostReadAt : conversation.guestReadAt,
    messages: await Promise.all(
      newest.reverse().map((message) => serializeMessage(message, user.id, { open, settled })),
    ),
  };
}

export async function markRead(user: BookingUser, id: string) {
  const { side } = await findOwnConversation(user, id);
  await prisma.conversation.update({
    where: { id },
    data: {
      [`${side}ReadAt`]: new Date(),
      [`${side}UnreadSince`]: null,
      [`${side}EmailedAt`]: null,
    },
  });
}
