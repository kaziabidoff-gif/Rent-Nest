import { InquiryStatus, NotificationType, Prisma, UserRole } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { screenText } from "../../core/screen-text";
import { assertNotBlocked } from "../messages/messages.blocks";
import { deliver } from "../messages/messages.deliver";
import { assertMessageLimit } from "../messages/messages.limits";
import { contactsOpen, openConversationIds } from "../messages/messages.open";
import { findOrCreateConversation } from "../messages/messages.send";
import { shownText } from "../messages/messages.serialize";

export class InquiryError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const inquiryInclude = {
  listing: {
    select: {
      id: true,
      title: true,
      city: true,
      area: true,
      listingType: true,
      provider: { select: { userId: true } },
    },
  },
  customer: { select: { id: true, firstName: true, lastName: true } },
  messages: {
    orderBy: { createdAt: "asc" as const },
    include: { sender: { select: { id: true, firstName: true, lastName: true } } },
  },
};
type InquiryResult = Prisma.RentalInquiryGetPayload<{ include: typeof inquiryInclude }>;

function isProvider(user: BookingUser) {
  return (
    user.roles.includes(UserRole.PROVIDER) &&
    user.providerProfile?.verificationStatus === "VERIFIED"
  );
}
function serializeInquiry(inquiry: InquiryResult, open: boolean) {
  return {
    ...inquiry,
    message: shownText(inquiry, open),
    listing: {
      id: inquiry.listing.id,
      title: inquiry.listing.title,
      city: inquiry.listing.city,
      area: inquiry.listing.area,
    },
    customer: { firstName: inquiry.customer.firstName, lastName: inquiry.customer.lastName },
    messages: inquiry.messages.map((message) => ({
      id: message.id,
      inquiryId: message.inquiryId,
      message: shownText(message, open),
      createdAt: message.createdAt,
      sender: {
        firstName: message.sender?.firstName ?? "Rent & Nest",
        lastName: message.sender?.lastName ?? null,
      },
    })),
  };
}

/** Contact details stay masked until both people have agreed to share them. */
async function presentInquiries(inquiries: InquiryResult[]) {
  const chats = inquiries.flatMap((inquiry) =>
    inquiry.messages.slice(0, 1).map((message) => ({
      id: message.conversationId,
      guestId: inquiry.customerId,
      listingId: inquiry.listingId,
      listing: { listingType: inquiry.listing.listingType },
    })),
  );
  const open = await openConversationIds(chats);
  return inquiries.map((inquiry) =>
    serializeInquiry(inquiry, open.has(inquiry.messages[0]?.conversationId ?? "")),
  );
}
const presentInquiry = async (inquiry: InquiryResult) => (await presentInquiries([inquiry]))[0]!;
function assertParticipant(
  user: BookingUser,
  inquiry: { customerId: string; listing: { provider: { userId: string } } },
) {
  if (inquiry.customerId === user.id && user.roles.includes(UserRole.CUSTOMER)) return;
  if (inquiry.listing.provider.userId !== user.id || !isProvider(user))
    throw new InquiryError(404, "INQUIRY_NOT_FOUND", "Inquiry not found.");
}

/** The inquiry this person already has open for this home, if any. */
export function findOpenInquiry(
  database: Prisma.TransactionClient,
  customerId: string,
  listingId: string,
) {
  return database.rentalInquiry.findFirst({
    where: { customerId, listingId, status: { not: InquiryStatus.CLOSED } },
    orderBy: { createdAt: "desc" },
  });
}

async function assertNoOpenInquiry(
  database: Prisma.TransactionClient,
  customerId: string,
  listingId: string,
) {
  if (await findOpenInquiry(database, customerId, listingId))
    throw new InquiryError(
      409,
      "INQUIRY_ALREADY_OPEN",
      "You already have an open inquiry for this home. Continue it in your inquiries.",
    );
}

export async function createInquiry(user: BookingUser, listingId: string, message: string) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new InquiryError(403, "FORBIDDEN", "A customer role is required to send an inquiry.");
  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      status: "PUBLISHED",
      listingType: "LONG_TERM",
      longTermDetails: { isNot: null },
    },
    select: {
      id: true,
      title: true,
      provider: { select: { userId: true, verificationStatus: true } },
    },
  });
  if (!listing)
    throw new InquiryError(404, "LISTING_NOT_FOUND", "Published long-term listing not found.");
  if (listing.provider.verificationStatus !== "VERIFIED")
    throw new InquiryError(
      409,
      "PROVIDER_NOT_VERIFIED",
      "This provider is not eligible to receive inquiries.",
    );
  await assertNoOpenInquiry(prisma, user.id, listingId);
  const conversation = await findOrCreateConversation(user.id, listing);
  await assertNotBlocked(user.id, listing.provider.userId);
  await assertMessageLimit(user.id);
  const { text } = await screenText(user, "INQUIRY", message);
  const inquiryId = await prisma.$transaction(async (tx) => {
    // Two quick clicks must not both pass the check, so the pair is locked and checked again.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}), hashtext(${listingId}))`;
    await assertNoOpenInquiry(tx, user.id, listingId);
    const inquiry = await tx.rentalInquiry.create({
      data: { listingId, customerId: user.id, message: text },
    });
    await deliver(tx, conversation, { senderId: user.id, message: text, inquiryId: inquiry.id });
    await tx.notification.create({
      data: {
        userId: listing.provider.userId,
        title: "New rental inquiry",
        message: `A customer asked about ${listing.title}.`,
        notificationType: NotificationType.INQUIRY,
        relatedEntityType: "INQUIRY",
        relatedEntityId: inquiry.id,
      },
    });
    return inquiry.id;
  });
  return getInquiry(user, inquiryId);
}

export async function listInquiries(user: BookingUser, providerView = false) {
  if (providerView && !isProvider(user))
    throw new InquiryError(403, "FORBIDDEN", "A verified provider account is required.");
  if (!providerView && !user.roles.includes(UserRole.CUSTOMER))
    throw new InquiryError(403, "FORBIDDEN", "A customer role is required.");
  const where = providerView
    ? { listing: { provider: { userId: user.id } } }
    : { customerId: user.id };
  const inquiries = await prisma.rentalInquiry.findMany({
    where,
    include: inquiryInclude,
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return presentInquiries(inquiries);
}

export async function getInquiry(user: BookingUser, id: string) {
  const inquiry = await prisma.rentalInquiry.findUnique({ where: { id }, include: inquiryInclude });
  if (!inquiry) throw new InquiryError(404, "INQUIRY_NOT_FOUND", "Inquiry not found.");
  assertParticipant(user, inquiry);
  return presentInquiry(inquiry);
}

export async function sendInquiryMessage(user: BookingUser, id: string, message: string) {
  const inquiry = await prisma.rentalInquiry.findUnique({
    where: { id },
    include: {
      listing: {
        select: { title: true, listingType: true, provider: { select: { userId: true } } },
      },
    },
  });
  if (!inquiry) throw new InquiryError(404, "INQUIRY_NOT_FOUND", "Inquiry not found.");
  assertParticipant(user, inquiry);
  if (inquiry.status === InquiryStatus.CLOSED)
    throw new InquiryError(409, "INQUIRY_CLOSED", "This inquiry is closed.");
  const provider = inquiry.listing.provider.userId === user.id;
  if (provider && !isProvider(user))
    throw new InquiryError(403, "FORBIDDEN", "A verified provider account is required.");
  const recipientId = provider ? inquiry.customerId : inquiry.listing.provider.userId;
  const hostId = inquiry.listing.provider.userId;
  const conversation = await prisma.conversation.upsert({
    where: {
      guestId_listingId: { guestId: inquiry.customerId, listingId: inquiry.listingId },
    },
    create: { guestId: inquiry.customerId, hostId, listingId: inquiry.listingId },
    update: {},
  });
  await assertNotBlocked(inquiry.customerId, hostId);
  await assertMessageLimit(user.id);
  const open = await contactsOpen({ ...conversation, listing: inquiry.listing });
  const { text } = await screenText(user, "MESSAGE", message, { contactsOpen: open });
  await prisma.$transaction(async (tx) => {
    const changed = await tx.rentalInquiry.updateMany({
      where: { id, status: { not: InquiryStatus.CLOSED } },
      data: { updatedAt: new Date() },
    });
    if (!changed.count) throw new InquiryError(409, "INQUIRY_CLOSED", "This inquiry is closed.");
    await deliver(tx, conversation, { senderId: user.id, message: text, inquiryId: id });
    await tx.notification.create({
      data: {
        userId: recipientId,
        title: provider ? "Provider replied to your inquiry" : "Customer sent a message",
        message: `There is a new message about ${inquiry.listing.title}.`,
        notificationType: NotificationType.INQUIRY,
        relatedEntityType: "INQUIRY",
        relatedEntityId: id,
      },
    });
  });
  return getInquiry(user, id);
}

export async function updateInquiryStatus(
  user: BookingUser,
  id: string,
  status: "RESPONDED" | "CLOSED",
) {
  if (!isProvider(user))
    throw new InquiryError(403, "FORBIDDEN", "A verified provider account is required.");
  const inquiry = await prisma.rentalInquiry.findUnique({
    where: { id },
    include: { listing: { select: { title: true, provider: { select: { userId: true } } } } },
  });
  if (!inquiry || inquiry.listing.provider.userId !== user.id)
    throw new InquiryError(404, "INQUIRY_NOT_FOUND", "Inquiry not found.");
  if (inquiry.status === InquiryStatus.CLOSED)
    throw new InquiryError(409, "INQUIRY_CLOSED", "This inquiry is already closed.");
  await prisma.$transaction(async (tx) => {
    await tx.rentalInquiry.update({ where: { id }, data: { status } });
    await tx.notification.create({
      data: {
        userId: inquiry.customerId,
        title: status === "CLOSED" ? "Inquiry closed" : "Inquiry updated",
        message: `Your inquiry about ${inquiry.listing.title} was ${status === "CLOSED" ? "closed" : "marked as responded"}.`,
        notificationType: NotificationType.INQUIRY,
        relatedEntityType: "INQUIRY",
        relatedEntityId: id,
      },
    });
  });
  return getInquiry(user, id);
}
