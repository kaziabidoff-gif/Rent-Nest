import {
  BookingStatus,
  CancellationStatus,
  NotificationType,
  PricingUnit,
  Prisma,
  UserRole,
} from "@prisma/client";
import { issueMissingStayTicket } from "../experiences/experiences.tickets";
import { randomUUID } from "node:crypto";
import { validateStayDays } from "../availability/availability.calendar";
import { DEFAULT_SLOT_MINUTES, MAX_ADVANCE_DAYS } from "../availability/availability.engine-config";
import { hasAnyHours, weeklyWindows } from "../availability/availability.rules";
import { latestBookableStart, validateSlotSpan } from "../availability/availability.slots";
import { localMinutesAfterMidnight } from "../availability/availability.time-rules";
import { prisma } from "../../core/db";
import { quote, QuoteError, serializeQuoteLine } from "../pricing/pricing.quote";
import { guestRefundShare, HOST_CANCEL_REFUND_SHARE } from "../payments/payments.cancellation-rule";
import {
  ACCEPTED_HOLD_MINUTES,
  INSTANT_HOLD_MINUTES,
  paymentDeadline,
} from "../payments/payments.holds";
import { paymentSummary, refundBooking } from "../payments/payments.refunds";
import { expireHolds, lockSession, returnSeats } from "../experiences/experiences.seats";
import type { BookingUser } from "../auth/auth.require-user";
import { isBookingConflict } from "./bookings.conflict";
import { expireStayHolds } from "./bookings.holds";
import { sendBookingEmails, type BookingEmailEvent } from "./bookings.email";
import { serializeMedia } from "../listings/listings.serializers";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage } from "../media/media.storage";
import { calculateDurationUnits, canTransitionBooking, BookingRuleError } from "./bookings.rules";

const { presentMedia } = createMediaPresenter(r2Storage);

const activeStatuses: BookingStatus[] = [
  BookingStatus.PENDING_PROVIDER,
  BookingStatus.AWAITING_PAYMENT,
  BookingStatus.CONFIRMED,
];
/** How long after an experience ends its host's money is released, unless the guest confirms sooner. */
export const AUTO_COMPLETE_HOURS = 24;
const cancellableStatuses: BookingStatus[] = activeStatuses;
export const bookingInclude = {
  listing: {
    select: {
      id: true,
      title: true,
      city: true,
      area: true,
      price: true,
      currency: true,
      address: true,
      listingType: true,
      shortTermDetails: { select: { pricingUnit: true, durationUnit: true } },
      media: {
        where: { mediaType: "IMAGE" as const, isPending: false },
        orderBy: [
          { isPrimary: "desc" as const },
          { displayOrder: "asc" as const },
          { createdAt: "asc" as const },
        ],
        take: 1,
      },
      experienceDetails: { select: { meetingPoint: true } },
      provider: { select: { userId: true } },
    },
  },
  customer: { select: { id: true, firstName: true, lastName: true } },
  lines: { orderBy: { position: "asc" as const } },
  cancellations: {
    orderBy: { requestedAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      reason: true,
      status: true,
      decisionNote: true,
      requestedAt: true,
      decidedAt: true,
    },
  },
  payments: {
    where: { paidAt: { not: null } },
    select: { amount: true, refunds: { select: { amount: true, status: true } } },
  },
} satisfies Prisma.BookingInclude;
export type BookingResult = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export class BookingError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The meeting place is private until the booking is confirmed, for the guest as for everyone else. */
function meetingPlace({ status, listing }: BookingResult) {
  if (
    !listing.experienceDetails ||
    (status !== BookingStatus.CONFIRMED && status !== BookingStatus.COMPLETED)
  )
    return null;
  return { address: listing.address, meetingPoint: listing.experienceDetails.meetingPoint };
}

/** `includeCustomer` is the host's view: it names the guest and leaves out the ticket code, which only the guest may show. */
export function serialize(booking: BookingResult, includeCustomer = false) {
  const {
    listing,
    customer,
    lines,
    payments,
    ticketCode,
    commissionRate: _commissionRate,
    payoutId: _payoutId,
    idempotencyKey: _idempotencyKey,
    ...data
  } = booking;
  return {
    ...data,
    totalPrice: booking.totalPrice.toString(),
    lines: lines.map(serializeQuoteLine),
    listing: {
      id: listing.id,
      title: listing.title,
      city: listing.city,
      area: listing.area,
      listingType: listing.listingType,
      price: listing.price.toString(),
      currency: listing.currency,
      shortTermDetails: listing.shortTermDetails,
      media: listing.media.map(serializeMedia),
    },
    meetingPlace: meetingPlace(booking),
    payment: paymentSummary(payments),
    ...(includeCustomer
      ? {}
      : { ticketCode: booking.status === BookingStatus.CONFIRMED ? ticketCode : null }),
    ...(includeCustomer
      ? { customer: { firstName: customer.firstName, lastName: customer.lastName } }
      : {}),
  };
}
function emailInfo(booking: BookingResult) {
  return {
    id: booking.id,
    reference: booking.bookingReference,
    listingTitle: booking.listing.title,
    startAt: booking.startAt,
    endAt: booking.endAt,
    totalPrice: booking.totalPrice.toString(),
    currency: booking.currency,
    customerId: booking.customerId,
    providerUserId: booking.listing.provider.userId,
  };
}
/** Fire and forget: the booking is already saved and emailing never fails the request. */
export function emailLater(event: BookingEmailEvent, booking: BookingResult) {
  void sendBookingEmails(event, emailInfo(booking));
}
const dhakaTime = (value: Date) =>
  value.toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });
function overlapConflict(message = "This time is no longer available."): never {
  throw new BookingError(409, "BOOKING_PERIOD_UNAVAILABLE", message);
}
function matchesConfiguredTime(value: Date, configured: Date | null) {
  return (
    !configured ||
    localMinutesAfterMidnight(value) === configured.getUTCHours() * 60 + configured.getUTCMinutes()
  );
}

async function checkAvailability(listingId: string, startAt: Date, endAt: Date) {
  if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime()) || startAt >= endAt)
    throw new BookingError(400, "VALIDATION_ERROR", "Check-out must be later than check-in.");
  if (startAt <= new Date())
    throw new BookingError(400, "VALIDATION_ERROR", "Choose a future check-in time.");
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, status: "PUBLISHED", listingType: "SHORT_TERM" },
    include: {
      shortTermDetails: true,
      extraCharges: { orderBy: [{ isMandatory: "desc" }, { createdAt: "asc" }, { name: "asc" }] },
      provider: true,
      availabilityRules: true,
      blockedPeriods: { where: { startAt: { lt: endAt }, endAt: { gt: startAt } } },
      bookings: {
        where: { status: { in: activeStatuses }, startAt: { lt: endAt }, endAt: { gt: startAt } },
      },
    },
  });
  if (!listing?.shortTermDetails)
    throw new BookingError(404, "LISTING_NOT_FOUND", "Published short-term listing not found.");
  if (listing.provider.verificationStatus !== "VERIFIED")
    throw new BookingError(
      409,
      "PROVIDER_NOT_VERIFIED",
      "This provider is not eligible to accept bookings.",
    );
  if (listing.currency !== "BDT")
    throw new BookingError(
      409,
      "LISTING_CURRENCY_UNSUPPORTED",
      "This listing is not configured in BDT.",
    );
  const details = listing.shortTermDetails;
  let units: number;
  try {
    units = calculateDurationUnits(startAt, endAt, details.durationUnit);
  } catch (error) {
    if (error instanceof BookingRuleError)
      throw new BookingError(400, "VALIDATION_ERROR", error.message);
    throw error;
  }
  // A session is booked by its own length, which the schedule check enforces, so the hour limits don't apply to it.
  if (
    details.pricingUnit !== PricingUnit.SESSION &&
    ((details.minimumDuration !== null && units < details.minimumDuration) ||
      (details.maximumDuration !== null && units > details.maximumDuration))
  )
    throw new BookingError(
      422,
      "INVALID_DURATION",
      "The selected period is outside this listing's duration limits.",
    );
  if (
    !matchesConfiguredTime(startAt, details.checkInTime) ||
    !matchesConfiguredTime(endAt, details.checkOutTime)
  )
    throw new BookingError(
      422,
      "INVALID_CHECK_IN_OUT_TIME",
      "Choose the check-in and check-out times set for this listing (Asia/Dhaka).",
    );
  // Opening hours are checked before overlaps so guests get the most useful reason first.
  const weekly = weeklyWindows(listing.availabilityRules);
  if (!hasAnyHours(weekly)) overlapConflict("The host has not opened dates for this listing yet.");
  if (startAt > latestBookableStart(new Date()))
    throw new BookingError(
      400,
      "VALIDATION_ERROR",
      `Bookings can be made up to ${MAX_ADVANCE_DAYS} days ahead.`,
    );
  const scheduleProblem =
    details.durationUnit === "HOUR"
      ? validateSlotSpan(
          startAt,
          endAt,
          weekly,
          details.sessionDurationMinutes ?? DEFAULT_SLOT_MINUTES,
          details.sessionDurationMinutes !== null,
        )
      : validateStayDays(startAt, endAt, weekly);
  if (scheduleProblem) overlapConflict(scheduleProblem);
  if (listing.blockedPeriods.length || listing.bookings.length) overlapConflict();
  return listing;
}

type QuoteRequest = {
  listingId: string;
  startAt: Date;
  endAt: Date;
  guestCount: number;
  extraChargeIds?: string[];
};

/** Checks the period and guests, then prices them. The price check and the saved booking both come through here. */
async function checkAndQuote(input: QuoteRequest) {
  const listing = await checkAvailability(input.listingId, input.startAt, input.endAt);
  const details = listing.shortTermDetails!;
  if (
    !Number.isInteger(input.guestCount) ||
    input.guestCount < 1 ||
    (details.capacity !== null && input.guestCount > details.capacity)
  )
    throw new BookingError(
      422,
      "CAPACITY_EXCEEDED",
      "Guest count must be positive and fit the listing capacity.",
    );
  try {
    return {
      listing,
      ...quote({
        price: listing.price,
        pricingUnit: details.pricingUnit,
        durationUnit: details.durationUnit,
        sessionDurationMinutes: details.sessionDurationMinutes,
        startAt: input.startAt,
        endAt: input.endAt,
        guestCount: input.guestCount,
        extras: listing.extraCharges,
        chosenExtraIds: input.extraChargeIds ?? [],
      }),
    };
  } catch (error) {
    if (error instanceof QuoteError) throw new BookingError(422, error.code, error.message);
    throw error;
  }
}

export async function getAvailability(input: QuoteRequest) {
  try {
    const { lines, total } = await checkAndQuote(input);
    return {
      available: true,
      totalPrice: total.toString(),
      currency: "BDT",
      lines: lines.map(serializeQuoteLine),
    };
  } catch (error) {
    if (error instanceof BookingError && error.status === 409)
      return { available: false, reason: error.message };
    throw error;
  }
}

export async function createBooking(
  user: BookingUser,
  input: QuoteRequest,
  idempotencyKey?: string,
) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new BookingError(403, "FORBIDDEN", "A customer role is required to book a listing.");
  if (idempotencyKey && !/^[\w-]{8,64}$/.test(idempotencyKey))
    throw new BookingError(400, "VALIDATION_ERROR", "Invalid idempotency key.");
  if (idempotencyKey) {
    const existing = await prisma.booking.findUnique({
      where: { idempotencyKey },
      include: bookingInclude,
    });
    if (existing) {
      if (existing.customerId !== user.id)
        throw new BookingError(
          409,
          "REQUEST_CONFLICT",
          "This idempotency key has already been used.",
        );
      return serialize(existing);
    }
  }
  await expireAndCompleteBookings();
  const { listing, lines, total } = await checkAndQuote(input);
  // Instant booking skips the host's answer and goes straight to payment.
  const instant = listing.shortTermDetails!.instantBooking;
  if (instant && listing.provider.userId === user.id)
    throw new BookingError(403, "OWN_LISTING", "You cannot book your own listing.");
  const now = new Date();
  try {
    const booking = await prisma.$transaction(
      async (tx) => {
        const created = await tx.booking.create({
          data: {
            bookingReference: `RN-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
            idempotencyKey,
            listingId: listing.id,
            customerId: user.id,
            startAt: input.startAt,
            endAt: input.endAt,
            guestCount: input.guestCount,
            totalPrice: total,
            lines: { create: lines.map((line, position) => ({ position, ...line })) },
            currency: "BDT",
            instant,
            status: instant ? BookingStatus.AWAITING_PAYMENT : BookingStatus.PENDING_PROVIDER,
            expiresAt: instant
              ? paymentDeadline(now, input.startAt, INSTANT_HOLD_MINUTES)
              : new Date(now.getTime() + 24 * 60 * 60 * 1000),
          },
          include: bookingInclude,
        });
        // The host hears of an instant booking once it is paid for.
        if (instant) return created;
        await tx.notification.createMany({
          data: [
            {
              userId: user.id,
              title: "Booking request sent",
              message: `Your request for ${listing.title} (${input.startAt.toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" })}) is waiting for the host to approve it.`,
              notificationType: NotificationType.BOOKING,
              relatedEntityType: "BOOKING",
              relatedEntityId: created.id,
            },
            {
              userId: listing.provider.userId,
              title: "New booking request",
              message: `New booking request for ${listing.title} on ${input.startAt.toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" })}. Approve or decline it within 24 hours.`,
              notificationType: NotificationType.BOOKING,
              relatedEntityType: "BOOKING",
              relatedEntityId: created.id,
            },
          ],
        });
        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    if (!instant) emailLater("requested", booking);
    return serialize(booking);
  } catch (error) {
    if (
      idempotencyKey &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const retried = await prisma.booking.findUnique({
        where: { idempotencyKey },
        include: bookingInclude,
      });
      if (retried?.customerId === user.id) return serialize(retried);
    }
    if (isBookingConflict(error))
      overlapConflict("These dates were just booked. Choose another period.");
    throw error;
  }
}

export async function presentBooking(
  booking: BookingResult,
  includeCustomer = false,
  mediaPresenter = presentMedia,
) {
  const serialized = serialize(booking, includeCustomer);
  const media = await Promise.all(booking.listing.media.map(mediaPresenter));
  return { ...serialized, listing: { ...serialized.listing, media } };
}

export async function listBookings(user: BookingUser, providerView = false) {
  if (providerView && !isVerifiedProvider(user))
    throw new BookingError(403, "FORBIDDEN", "A verified provider account is required.");
  if (!providerView && !user.roles.includes(UserRole.CUSTOMER))
    throw new BookingError(403, "FORBIDDEN", "A customer role is required.");
  // Seats someone picked and then swapped or dropped before paying are noise: guests don't see swapped holds, hosts see no unpaid ones.
  // The same goes for an instant booking of a stay or venue that was never paid for.
  const unpaidInstant: Prisma.BookingWhereInput = {
    instant: true,
    payments: { none: { paidAt: { not: null } } },
    status: {
      in: [BookingStatus.AWAITING_PAYMENT, BookingStatus.EXPIRED, BookingStatus.CANCELLED],
    },
  };
  const swappedHold: Prisma.BookingWhereInput = {
    sessionId: { not: null },
    status: BookingStatus.CANCELLED,
    cancellations: { none: {} },
  };
  const unpaidHold: Prisma.BookingWhereInput = {
    sessionId: { not: null },
    status: { in: [BookingStatus.AWAITING_PAYMENT, BookingStatus.EXPIRED] },
  };
  const where: Prisma.BookingWhereInput = providerView
    ? { listing: { provider: { userId: user.id } }, NOT: [swappedHold, unpaidHold, unpaidInstant] }
    : { customerId: user.id, NOT: swappedHold };
  const bookings = await prisma.booking.findMany({
    where,
    include: bookingInclude,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return Promise.all(bookings.map((booking) => presentBooking(booking, providerView)));
}

function isVerifiedProvider(user: BookingUser) {
  return (
    user.roles.includes(UserRole.PROVIDER) &&
    user.providerProfile?.verificationStatus === "VERIFIED"
  );
}

export async function getBooking(user: BookingUser, id: string) {
  const alternatives: Prisma.BookingWhereInput[] = [];
  if (user.roles.includes(UserRole.CUSTOMER)) alternatives.push({ customerId: user.id });
  if (isVerifiedProvider(user)) alternatives.push({ listing: { provider: { userId: user.id } } });
  const find = () =>
    prisma.booking.findFirst({ where: { id, OR: alternatives }, include: bookingInclude });
  let booking = alternatives.length ? await find() : null;
  if (booking?.customerId === user.id && !booking.ticketCode)
    if (await issueMissingStayTicket(id)) booking = await find();
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  return presentBooking(
    booking,
    booking.listing && isVerifiedProvider(user) && booking.listing.provider.userId === user.id,
  );
}

/** An unpaid hold the host was never told about: seats, or an instant booking. */
function isSilentHold(booking: BookingResult) {
  return (
    booking.status === BookingStatus.AWAITING_PAYMENT &&
    (booking.sessionId !== null || booking.instant)
  );
}

export async function cancelBooking(user: BookingUser, id: string, reason?: string) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new BookingError(403, "FORBIDDEN", "A customer role is required.");
  const booking = await prisma.booking.findFirst({
    where: { id, customerId: user.id },
    include: bookingInclude,
  });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  const now = new Date();
  if (
    !cancellableStatuses.includes(booking.status) ||
    booking.startAt <= now ||
    (booking.status !== BookingStatus.CONFIRMED && booking.expiresAt && booking.expiresAt <= now)
  )
    throw new BookingError(
      409,
      "CANCELLATION_NOT_ALLOWED",
      "This booking can no longer be cancelled.",
    );
  if (booking.checkedInAt)
    throw new BookingError(
      409,
      "CANCELLATION_NOT_ALLOWED",
      "You are already checked in, so this booking can no longer be cancelled.",
    );
  if (!canTransitionBooking(booking.status, BookingStatus.CANCELLED))
    throw new BookingError(
      409,
      "BOOKING_STATE_CONFLICT",
      "This booking cannot transition to cancelled.",
    );
  const updated = await prisma.$transaction(async (tx) => {
    if (booking.sessionId) await lockSession(tx, booking.sessionId);
    const changed = await tx.booking.updateMany({
      where: {
        id,
        customerId: user.id,
        status: booking.status,
        checkedInAt: null,
        startAt: { gt: now },
        ...(booking.status !== BookingStatus.CONFIRMED ? { expiresAt: { gt: now } } : {}),
      },
      data: { status: BookingStatus.CANCELLED, expiresAt: null },
    });
    if (!changed.count)
      throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This booking has already changed.");
    if (booking.sessionId) await returnSeats(tx, booking.sessionId, booking.guestCount);
    const refund = await refundBooking(
      tx,
      id,
      guestRefundShare(booking.startAt, now),
      "The guest cancelled.",
    );
    await tx.bookingCancellation.create({
      data: {
        bookingId: id,
        requestedBy: user.id,
        reason: reason ?? null,
        status: CancellationStatus.COMPLETED,
        decisionNote: refund
          ? `Customer cancellation before start; BDT ${refund.toString()} to be refunded.`
          : "Customer cancellation before start; no fee or refund applies.",
        decidedAt: now,
      },
    });
    // The host never heard about an unpaid hold, so dropping one is silent.
    if (!isSilentHold(booking))
      await tx.notification.createMany({
        data: [
          {
            userId: booking.customerId,
            title: "Booking cancelled",
            message: `Your booking for ${booking.listing.title} has been cancelled.`,
            notificationType: NotificationType.BOOKING,
            relatedEntityType: "BOOKING",
            relatedEntityId: id,
          },
          {
            userId: booking.listing.provider.userId,
            title: "Booking cancelled",
            message: `A customer cancelled their booking for ${booking.listing.title}.`,
            notificationType: NotificationType.BOOKING,
            relatedEntityType: "BOOKING",
            relatedEntityId: id,
          },
        ],
      });
    return tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
  });
  if (!isSilentHold(booking)) emailLater("cancelled", updated);
  return serialize(updated);
}

export async function decideBooking(user: BookingUser, id: string, decision: "approve" | "reject") {
  if (!isVerifiedProvider(user))
    throw new BookingError(403, "FORBIDDEN", "A verified provider account is required.");
  const booking = await prisma.booking.findFirst({
    where: { id, listing: { provider: { userId: user.id } } },
    include: bookingInclude,
  });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  const now = new Date();
  if (
    booking.status !== BookingStatus.PENDING_PROVIDER ||
    !booking.expiresAt ||
    booking.expiresAt <= now
  )
    throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This request is no longer pending.");
  const approved = decision === "approve";
  if (approved && booking.startAt <= now)
    throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This time has already started.");
  const nextStatus = approved ? BookingStatus.AWAITING_PAYMENT : BookingStatus.REJECTED;
  const payBy = approved ? paymentDeadline(now, booking.startAt, ACCEPTED_HOLD_MINUTES) : null;
  if (!canTransitionBooking(booking.status, nextStatus))
    throw new BookingError(
      409,
      "BOOKING_STATE_CONFLICT",
      "This booking cannot transition to that status.",
    );
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: {
        id,
        listing: { provider: { userId: user.id } },
        status: BookingStatus.PENDING_PROVIDER,
        expiresAt: { gt: now },
      },
      data: { status: nextStatus, providerResponseAt: now, expiresAt: payBy },
    });
    if (!changed.count)
      throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This request has already changed.");
    const result = await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
    await tx.notification.create({
      data: {
        userId: booking.customerId,
        title: payBy ? "Pay to confirm your booking" : "Booking declined",
        message: payBy
          ? `${booking.listing.title}: your request was approved. Pay by ${dhakaTime(payBy)} or the dates open again.`
          : `${booking.listing.title}: your request was declined.`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: id,
      },
    });
    return result;
  });
  emailLater(decision === "approve" ? "approved" : "rejected", updated);
  return serialize(updated);
}

/** The host calls off a stay or venue booking. The guest gets everything back. Sessions are cancelled as a whole instead. */
export async function cancelByHost(
  user: BookingUser,
  id: string,
  reason: string,
  now = new Date(),
) {
  if (!isVerifiedProvider(user))
    throw new BookingError(403, "FORBIDDEN", "A verified provider account is required.");
  const booking = await prisma.booking.findFirst({
    where: { id, sessionId: null, listing: { provider: { userId: user.id } } },
  });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  const cancellable: BookingStatus[] = [BookingStatus.AWAITING_PAYMENT, BookingStatus.CONFIRMED];
  if (!cancellable.includes(booking.status) || booking.startAt <= now)
    throw new BookingError(
      409,
      "CANCELLATION_NOT_ALLOWED",
      "This booking can no longer be cancelled.",
    );
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id, status: booking.status },
      data: { status: BookingStatus.CANCELLED, expiresAt: null },
    });
    if (!changed.count)
      throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This booking has already changed.");
    await refundBooking(tx, id, HOST_CANCEL_REFUND_SHARE, "The host cancelled the booking.");
    await tx.bookingCancellation.create({
      data: {
        bookingId: id,
        requestedBy: user.id,
        reason,
        status: CancellationStatus.COMPLETED,
        decisionNote: "Cancelled by the host.",
        decidedAt: now,
      },
    });
    const result = await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
    await tx.notification.create({
      data: {
        userId: booking.customerId,
        title: "The host cancelled",
        message: `Your booking of ${result.listing.title} was cancelled by the host. Reason: ${reason}`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: id,
      },
    });
    return result;
  });
  emailLater("hostCancelled", updated);
  return serialize(updated, true);
}

export async function expireAndCompleteBookings() {
  const now = new Date();
  await expireHolds(now);
  await prisma.$transaction((tx) => expireStayHolds(tx, now));
  const expired = await prisma.booking.findMany({
    where: { status: BookingStatus.PENDING_PROVIDER, expiresAt: { lte: now } },
    select: {
      id: true,
      customerId: true,
      listing: { select: { title: true, provider: { select: { userId: true } } } },
    },
  });
  for (const booking of expired)
    await prisma.$transaction(async (tx) => {
      if (!canTransitionBooking(BookingStatus.PENDING_PROVIDER, BookingStatus.EXPIRED)) return;
      const changed = await tx.booking.updateMany({
        where: { id: booking.id, status: BookingStatus.PENDING_PROVIDER, expiresAt: { lte: now } },
        data: { status: BookingStatus.EXPIRED, expiresAt: null },
      });
      if (changed.count)
        await tx.notification.createMany({
          data: [booking.customerId, booking.listing.provider.userId].map((userId) => ({
            userId,
            title: "Booking request expired",
            message: `The request for ${booking.listing.title} expired without a decision.`,
            notificationType: NotificationType.BOOKING,
            relatedEntityType: "BOOKING",
            relatedEntityId: booking.id,
          })),
        });
    });
  // An experience completes by itself only after a check-in, a day after it ended. Until then its guest can do it.
  const completed = await prisma.booking.findMany({
    where: {
      status: BookingStatus.CONFIRMED,
      OR: [
        { sessionId: null, endAt: { lte: now } },
        {
          sessionId: { not: null },
          checkedInAt: { not: null },
          endAt: { lte: new Date(now.getTime() - AUTO_COMPLETE_HOURS * 60 * 60 * 1000) },
        },
      ],
    },
    select: {
      id: true,
      customerId: true,
      listing: { select: { title: true, provider: { select: { userId: true } } } },
    },
  });
  for (const booking of completed)
    await prisma.$transaction(async (tx) => {
      if (!canTransitionBooking(BookingStatus.CONFIRMED, BookingStatus.COMPLETED)) return;
      const changed = await tx.booking.updateMany({
        where: { id: booking.id, status: BookingStatus.CONFIRMED, endAt: { lte: now } },
        data: { status: BookingStatus.COMPLETED },
      });
      if (changed.count)
        await tx.notification.createMany({
          data: [booking.customerId, booking.listing.provider.userId].map((userId) => ({
            userId,
            title: "Booking completed",
            message: `Your booking for ${booking.listing.title} is complete.`,
            notificationType: NotificationType.BOOKING,
            relatedEntityType: "BOOKING",
            relatedEntityId: booking.id,
          })),
        });
    });
}
