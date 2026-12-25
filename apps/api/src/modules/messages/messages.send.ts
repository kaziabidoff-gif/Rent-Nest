import { InquiryStatus, ListingType, Prisma, UserRole } from "@prisma/client";
import { prisma } from "../../core/db";
import { screenText } from "../../core/screen-text";
import type { BookingUser } from "../auth/auth.require-user";
import { findOwnConversation, type ConversationRow } from "./messages.access";
import { assertNotBlocked } from "./messages.blocks";
import { deliver } from "./messages.deliver";
import { MessageError } from "./messages.errors";
import { assertMessageLimit, assertNewConversationLimit } from "./messages.limits";
import { contactsOpen } from "./messages.open";
import { serializeMessage } from "./messages.serialize";

const RECENT_COUNT = 6;
const RECENT_MS = 24 * 60 * 60_000;

/** This person's last messages here, oldest first, so a number sent in pieces is caught. */
async function recentTexts(conversationId: string, senderId: string) {
  const recent = await prisma.message.findMany({
    where: { conversationId, senderId, createdAt: { gt: new Date(Date.now() - RECENT_MS) } },
    orderBy: { createdAt: "desc" },
    take: RECENT_COUNT,
    select: { message: true },
  });
  return recent.reverse().map((entry) => entry.message);
}

export function openInquiry(guestId: string, listingId: string) {
  return prisma.rentalInquiry.findFirst({
    where: { customerId: guestId, listingId, status: { not: InquiryStatus.CLOSED } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
}

const findByClientKey = (senderId: string, clientKey: string | null) =>
  clientKey ? prisma.message.findFirst({ where: { senderId, clientKey } }) : Promise.resolve(null);

type Outgoing = { text: string; clientKey: string | null; inquiryId?: string };

/** Checks, cleans and saves one message. Sending the same clientKey again returns the first one. */
export async function sendToConversation(
  user: BookingUser,
  conversation: ConversationRow,
  outgoing: Outgoing,
) {
  const open = await contactsOpen(conversation);
  const settled = open;
  const serialize = (message: Parameters<typeof serializeMessage>[0]) =>
    serializeMessage(message, user.id, { open, settled });

  const repeat = await findByClientKey(user.id, outgoing.clientKey);
  if (repeat) return { message: await serialize(repeat), hidden: [] };

  await assertNotBlocked(conversation.guestId, conversation.hostId);
  await assertMessageLimit(user.id);
  const screened = await screenText(user, "MESSAGE", outgoing.text, {
    earlier: await recentTexts(conversation.id, user.id),
    contactsOpen: open,
  });
  if (!screened.text) throw new MessageError(400, "VALIDATION_ERROR", "Write a message first.");
  const inquiryId =
    outgoing.inquiryId ??
    (await openInquiry(conversation.guestId, conversation.listingId))?.id ??
    null;
  try {
    const created = await prisma.$transaction((tx) =>
      deliver(tx, conversation, {
        senderId: user.id,
        message: screened.text,
        clientKey: outgoing.clientKey,
        inquiryId,
      }),
    );
    return { message: await serialize(created), hidden: screened.hidden };
  } catch (error) {
    // Two taps arrived together: the unique key let only one in.
    const saved =
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
        ? await findByClientKey(user.id, outgoing.clientKey)
        : null;
    if (!saved) throw error;
    return { message: await serialize(saved), hidden: screened.hidden };
  }
}

export async function sendMessage(user: BookingUser, conversationId: string, outgoing: Outgoing) {
  const { conversation } = await findOwnConversation(user, conversationId);
  return sendToConversation(user, conversation, outgoing);
}

/** Finds the chat for this guest and listing, or creates it. */
export async function findOrCreateConversation(
  guestId: string,
  listing: { id: string; provider: { userId: string } },
) {
  const key = { guestId_listingId: { guestId, listingId: listing.id } };
  const existing = await prisma.conversation.findUnique({ where: key });
  if (existing) return existing;
  await assertNotBlocked(guestId, listing.provider.userId);
  await assertNewConversationLimit(guestId);
  return prisma.conversation.upsert({
    where: key,
    create: { guestId, listingId: listing.id, hostId: listing.provider.userId },
    update: {},
  });
}

async function publishedListing(listingId: string) {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, status: "PUBLISHED" },
    select: {
      id: true,
      listingType: true,
      provider: { select: { userId: true, verificationStatus: true } },
    },
  });
  if (!listing || listing.provider.verificationStatus !== "VERIFIED")
    throw new MessageError(404, "LISTING_NOT_FOUND", "Published listing not found.");
  return listing;
}

/** The first message about a listing. For a long-term home it also opens an inquiry, which visits need. */
export async function startConversation(user: BookingUser, listingId: string, outgoing: Outgoing) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new MessageError(403, "FORBIDDEN", "A customer account is required.");
  const listing = await publishedListing(listingId);
  if (listing.provider.userId === user.id)
    throw new MessageError(409, "OWN_LISTING", "This is your own listing.");
  const { id } = await findOrCreateConversation(user.id, listing);
  const { conversation } = await findOwnConversation(user, id);
  let inquiryId = (await openInquiry(user.id, listingId))?.id;
  if (!inquiryId && listing.listingType === ListingType.LONG_TERM) {
    const screened = await screenText(user, "INQUIRY", outgoing.text);
    inquiryId = (
      await prisma.rentalInquiry.create({
        data: { listingId, customerId: user.id, message: screened.text },
      })
    ).id;
  }
  const sent = await sendToConversation(user, conversation, { ...outgoing, inquiryId });
  return { conversationId: id, ...sent };
}
