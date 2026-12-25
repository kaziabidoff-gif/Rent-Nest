import { InquiryStatus, type MessageType, type Prisma } from "@prisma/client";

export type NewMessage = {
  senderId: string | null;
  message: string;
  type?: MessageType;
  inquiryId?: string | null;
  clientKey?: string | null;
  eventKey?: string | null;
  eventAt?: Date | null;
  photoKey?: string | null;
};
type Target = { id: string; guestId: string; hostId: string };

/** Sending counts as reading, and a side that did not write it now has something unread. */
async function markDelivered(
  tx: Prisma.TransactionClient,
  conversation: Target,
  senderId: string | null,
  at: Date,
) {
  const where = { id: conversation.id };
  await tx.conversation.update({ where, data: { lastMessageAt: at } });
  for (const side of ["guest", "host"] as const) {
    if (senderId === conversation[`${side}Id`])
      await tx.conversation.update({
        where,
        data: {
          [`${side}ReadAt`]: at,
          [`${side}UnreadSince`]: null,
          [`${side}EmailedAt`]: null,
        },
      });
    else
      await tx.conversation.updateMany({
        where: { ...where, [`${side}UnreadSince`]: null },
        data: { [`${side}UnreadSince`]: at },
      });
  }
}

/** The only place a message row is written. Callers have already checked and cleaned the text. */
export async function deliver(
  tx: Prisma.TransactionClient,
  conversation: Target,
  message: NewMessage,
) {
  const created = await tx.message.create({
    data: { conversationId: conversation.id, ...message },
  });
  await markDelivered(tx, conversation, message.senderId, created.createdAt);
  if (message.inquiryId)
    await tx.rentalInquiry.update({
      where: { id: message.inquiryId },
      data: {
        updatedAt: created.createdAt,
        ...(message.senderId === conversation.hostId ? { status: InquiryStatus.RESPONDED } : {}),
      },
    });
  return created;
}

/** Posts into the chat for this guest and listing from inside another feature's transaction. */
export async function addToChat(
  tx: Prisma.TransactionClient,
  pair: { guestId: string; hostId: string; listingId: string },
  message: NewMessage,
) {
  const conversation = await tx.conversation.upsert({
    where: { guestId_listingId: { guestId: pair.guestId, listingId: pair.listingId } },
    create: pair,
    update: {},
  });
  return deliver(tx, conversation, message);
}
