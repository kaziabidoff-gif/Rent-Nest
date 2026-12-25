import { ListingType } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { findOwnConversation, type ConversationRow, type Side } from "./messages.access";
import { assertNotBlocked } from "./messages.blocks";
import { MessageError } from "./messages.errors";
import { contactsOpen } from "./messages.open";
import { shownName } from "./messages.serialize";

const PHONE = /^\+?\d{8,15}$/;

export function readPhone(value: unknown) {
  const phone = typeof value === "string" ? value.replace(/[\s().-]/g, "") : "";
  if (!PHONE.test(phone))
    throw new MessageError(400, "VALIDATION_ERROR", "Enter your phone number to share it.");
  return phone;
}

const latestShare = (conversationId: string) =>
  prisma.contactShare.findFirst({
    where: { conversationId },
    orderBy: { requestedAt: "desc" },
  });

/** What one person sees about sharing: the card once open, otherwise who is waiting for whom. */
export async function contactState(
  conversation: ConversationRow,
  side: Side,
  userId: string,
  open: boolean,
) {
  const other = side === "guest" ? conversation.host : conversation.guest;
  const me = side === "guest" ? conversation.guest : conversation.host;
  const longTerm = conversation.listing.listingType === ListingType.LONG_TERM;
  const share = longTerm ? await latestShare(conversation.id) : null;
  const theirSharedPhone =
    share?.requestedById === userId ? share?.answeredPhone : share?.requestedPhone;
  const pending = share && share.accepted === null;
  return {
    open,
    byAgreement: longTerm,
    myPhone: me.phone,
    request: pending ? (share.requestedById === userId ? "waiting" : "asked") : null,
    card: open
      ? {
          name: shownName(other),
          phone: longTerm ? (theirSharedPhone ?? null) : other.phone,
          email: longTerm ? null : other.email,
        }
      : null,
  };
}

/** Long-term: ask to swap numbers. After a confirmed booking: add your own number to the card. */
export async function requestShare(user: BookingUser, conversationId: string, phone: unknown) {
  const { conversation } = await findOwnConversation(user, conversationId);
  const number = readPhone(phone);
  await assertNotBlocked(conversation.guestId, conversation.hostId);
  const open = await contactsOpen(conversation);
  if (conversation.listing.listingType !== ListingType.LONG_TERM) {
    if (!open)
      throw new MessageError(
        409,
        "CONTACTS_CLOSED",
        "Contact details open after the booking is confirmed.",
      );
    await prisma.user.update({ where: { id: user.id }, data: { phone: number } });
    return;
  }
  if (open) return;
  const share = await latestShare(conversation.id);
  if (share && share.accepted === null)
    throw new MessageError(409, "SHARE_PENDING", "A request is already waiting for an answer.");
  await prisma.contactShare.create({
    data: { conversationId, requestedById: user.id, requestedPhone: number },
  });
}

export async function answerShare(
  user: BookingUser,
  conversationId: string,
  accept: boolean,
  phone: unknown,
) {
  const { conversation } = await findOwnConversation(user, conversationId);
  if (accept) await assertNotBlocked(conversation.guestId, conversation.hostId);
  const share = await latestShare(conversation.id);
  if (!share || share.accepted !== null || share.requestedById === user.id)
    throw new MessageError(409, "NO_SHARE_REQUEST", "There is no request to answer.");
  await prisma.contactShare.update({
    where: { id: share.id },
    data: {
      accepted: accept,
      answeredById: user.id,
      answeredAt: new Date(),
      answeredPhone: accept ? readPhone(phone) : null,
    },
  });
}
