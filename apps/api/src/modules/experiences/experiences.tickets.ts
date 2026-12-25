import { BookingStatus, NotificationType, Prisma, UserRole } from "@prisma/client";
import { randomInt } from "node:crypto";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { BookingError } from "../bookings/bookings.service";
import { isDoorOpen } from "./experiences.check-in-window";

/** The launch rate. It is saved on each booking, so a later change never touches bookings already made. */
export const COMMISSION_RATE = 12;
/** Letters and digits that are hard to mix up when read aloud: no 0/O, 1/I/L, 5/S, 2/Z, 8/B. */
const CODE_LETTERS = "ACDEFGHJKMNPQRTUVWXY34679";
const CODE_LENGTH = 8;

// 25^8 codes, about 150 billion, so a clash is not worth handling: the whole confirmation would roll back and be retried.
function newTicketCode() {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_LETTERS[randomInt(CODE_LETTERS.length)],
  ).join("");
}

/** Must run inside the transaction that confirms the booking. */
export async function issueTicket(tx: Prisma.TransactionClient, bookingId: string) {
  const ticketCode = newTicketCode();
  await tx.booking.updateMany({
    where: { id: bookingId, ticketCode: null },
    data: { ticketCode, commissionRate: COMMISSION_RATE },
  });
}

/** A stay or venue ticket is only a code: it sets no commission, so what the host earns stays as it was. */
export async function issueStayTicket(tx: Prisma.TransactionClient, bookingId: string) {
  await tx.booking.updateMany({
    where: { id: bookingId, ticketCode: null },
    data: { ticketCode: newTicketCode() },
  });
}

/** For a stay or venue that was paid for before tickets existed. Says whether one was given now. */
export async function issueMissingStayTicket(bookingId: string, now = new Date()) {
  const changed = await prisma.booking.updateMany({
    where: {
      id: bookingId,
      sessionId: null,
      status: BookingStatus.CONFIRMED,
      ticketCode: null,
      endAt: { gt: now },
      payments: { some: { paidAt: { not: null } } },
    },
    data: { ticketCode: newTicketCode() },
  });
  return changed.count === 1;
}

export type CheckInResult =
  | {
      result: "LET_IN" | "ALREADY_USED";
      guest: { name: string; guestCount: number; extras: string[] };
      title: string;
      checkedInAt: Date;
    }
  | { result: "WRONG_SESSION"; title: string; startAt: Date }
  | { result: "NOT_VALID" };

/** The host scans or types the guest's code. The answer names nobody unless the ticket is good for this host. */
export async function checkIn(
  user: BookingUser,
  rawCode: string,
  sessionId?: string,
  now = new Date(),
): Promise<CheckInResult> {
  if (
    !user.roles.includes(UserRole.PROVIDER) ||
    user.providerProfile?.verificationStatus !== "VERIFIED"
  )
    throw new BookingError(403, "FORBIDDEN", "A verified host account is required.");
  const ticketCode = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const booking =
    ticketCode.length === CODE_LENGTH
      ? await prisma.booking.findFirst({
          where: {
            ticketCode,
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
            listing: { provider: { userId: user.id } },
            payments: { some: { paidAt: { not: null } } },
          },
          include: {
            listing: { select: { title: true } },
            customer: { select: { firstName: true, lastName: true } },
            lines: {
              where: { kind: "EXTRA" },
              orderBy: { position: "asc" },
              select: { label: true },
            },
          },
        })
      : null;
  if (!booking) return { result: "NOT_VALID" };
  const {
    listing: { title },
    startAt,
  } = booking;
  const guest = {
    name: [booking.customer.firstName, booking.customer.lastName].filter(Boolean).join(" "),
    guestCount: booking.guestCount,
    extras: booking.lines.map((line) => line.label),
  };
  if (sessionId && booking.sessionId !== sessionId)
    return { result: "WRONG_SESSION", title, startAt };
  if (booking.checkedInAt)
    return { result: "ALREADY_USED", guest, title, checkedInAt: booking.checkedInAt };
  if (!isDoorOpen(booking, now)) return { result: "WRONG_SESSION", title, startAt };

  const first = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, status: BookingStatus.CONFIRMED, checkedInAt: null },
      data: { checkedInAt: now },
    });
    // Told at once, so a check-in without the guest there does not go unnoticed.
    if (changed.count)
      await tx.notification.create({
        data: {
          userId: booking.customerId,
          title: "You are checked in",
          message: `The host of ${title} checked you in. If you are not there, contact support.`,
          notificationType: NotificationType.BOOKING,
          relatedEntityType: "BOOKING",
          relatedEntityId: booking.id,
        },
      });
    return changed.count === 1;
  });
  if (first) return { result: "LET_IN", guest, title, checkedInAt: now };
  // Someone else used the code, or the booking was cancelled, since we looked.
  const latest = await prisma.booking.findUniqueOrThrow({
    where: { id: booking.id },
    select: { checkedInAt: true },
  });
  return latest.checkedInAt
    ? { result: "ALREADY_USED", guest, title, checkedInAt: latest.checkedInAt }
    : { result: "NOT_VALID" };
}

/** The guest says it went well, which releases the host's money without waiting a day. */
export async function completeByGuest(user: BookingUser, bookingId: string, now = new Date()) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, customerId: user.id, sessionId: { not: null } },
    select: {
      status: true,
      endAt: true,
      listing: { select: { title: true, provider: { select: { userId: true } } } },
    },
  });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (booking.status === BookingStatus.COMPLETED) return { id: bookingId, status: booking.status };
  if (booking.status !== BookingStatus.CONFIRMED || booking.endAt > now)
    throw new BookingError(
      409,
      "NOT_FINISHED",
      "You can confirm this once the experience has ended.",
    );
  await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: bookingId, status: BookingStatus.CONFIRMED },
      data: { status: BookingStatus.COMPLETED },
    });
    if (changed.count)
      await tx.notification.create({
        data: {
          userId: booking.listing.provider.userId,
          title: "A guest confirmed it went well",
          message: `Your earnings for one booking of ${booking.listing.title} are ready.`,
          notificationType: NotificationType.BOOKING,
          relatedEntityType: "BOOKING",
          relatedEntityId: bookingId,
        },
      });
  });
  return { id: bookingId, status: BookingStatus.COMPLETED };
}
