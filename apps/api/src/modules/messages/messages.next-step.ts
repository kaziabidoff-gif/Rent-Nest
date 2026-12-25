import { BookingStatus, ListingType, VisitStatus } from "@prisma/client";
import { prisma } from "../../core/db";
import type { ConversationRow, Side } from "./messages.access";

export type NextStep =
  | { kind: "REQUEST_VISIT"; inquiryId: string | null }
  | { kind: "SEE_VISIT" }
  | { kind: "BOOK" }
  | { kind: "PAY" | "SEE_TICKET" | "SEE_BOOKING"; bookingId: string }
  | { kind: "ANSWER_REQUEST"; about: "booking" | "visit" }
  | { kind: "SEE_SESSION" }
  | null;

/** The newest booking that is still alive for this guest and listing. */
export function currentBooking(conversation: ConversationRow) {
  return prisma.booking.findFirst({
    where: {
      customerId: conversation.guestId,
      listingId: conversation.listingId,
      status: {
        in: [
          BookingStatus.PENDING_PROVIDER,
          BookingStatus.AWAITING_PAYMENT,
          BookingStatus.CONFIRMED,
        ],
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      startAt: true,
      guestCount: true,
      sessionId: true,
    },
  });
}

export function currentVisit(conversation: ConversationRow) {
  return prisma.propertyVisit.findFirst({
    where: {
      customerId: conversation.guestId,
      inquiry: { listingId: conversation.listingId },
      status: { notIn: [VisitStatus.REJECTED, VisitStatus.CANCELLED] },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, scheduledAt: true },
  });
}

export function nextStep(
  side: Side,
  listingType: ListingType,
  booking: Awaited<ReturnType<typeof currentBooking>>,
  visit: Awaited<ReturnType<typeof currentVisit>>,
  inquiryId: string | null,
): NextStep {
  if (listingType === ListingType.LONG_TERM) {
    if (side === "host")
      return visit?.status === VisitStatus.REQUESTED
        ? { kind: "ANSWER_REQUEST", about: "visit" }
        : null;
    return visit ? { kind: "SEE_VISIT" } : { kind: "REQUEST_VISIT", inquiryId };
  }
  if (side === "host") {
    if (booking?.status === BookingStatus.PENDING_PROVIDER)
      return { kind: "ANSWER_REQUEST", about: "booking" };
    return booking?.sessionId ? { kind: "SEE_SESSION" } : null;
  }
  if (!booking) return { kind: "BOOK" };
  if (booking.status === BookingStatus.AWAITING_PAYMENT)
    return { kind: "PAY", bookingId: booking.id };
  if (booking.status === BookingStatus.CONFIRMED && listingType === ListingType.EXPERIENCE)
    return { kind: "SEE_TICKET", bookingId: booking.id };
  return { kind: "SEE_BOOKING", bookingId: booking.id };
}
