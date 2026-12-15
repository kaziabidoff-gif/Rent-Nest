import { BookingStatus, CancellationStatus, NotificationType, Prisma, UserRole } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../db";
import { isWithinAvailabilityRules } from "../availability/time-rules";
import type { BookingUser } from "./auth";

export class BookingError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const activeStatuses: BookingStatus[] = [BookingStatus.PENDING_PROVIDER, BookingStatus.CONFIRMED];
const bookingInclude = { listing: { select: { id: true, title: true, city: true, area: true, price: true, currency: true, provider: { select: { userId: true } } } }, cancellations: { orderBy: { requestedAt: "desc" as const }, take: 1 } };
type BookingResult = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;
function serialize(booking: BookingResult) {
  const { listing, ...data } = booking;
  return { ...data, totalPrice: booking.totalPrice.toString(), listing: { id: listing.id, title: listing.title, city: listing.city, area: listing.area, price: listing.price.toString(), currency: listing.currency } };
}
function fail(message: string): never { throw new BookingError(409, "BOOKING_PERIOD_UNAVAILABLE", message); }
async function checkAvailability(listingId: string, startAt: Date, endAt: Date) {
  if (startAt >= endAt || startAt <= new Date()) throw new BookingError(400, "VALIDATION_ERROR", "Choose a future start time before the end time.");
  const listing = await prisma.listing.findFirst({ where: { id: listingId, status: "PUBLISHED", listingType: "SHORT_TERM" }, include: { shortTermDetails: true, provider: true, availabilityRules: true, blockedPeriods: { where: { startAt: { lt: endAt }, endAt: { gt: startAt } } }, bookings: { where: { status: { in: activeStatuses }, startAt: { lt: endAt }, endAt: { gt: startAt } } } } });
  if (!listing || !listing.shortTermDetails) throw new BookingError(404, "LISTING_NOT_FOUND", "Published short-term listing not found.");
  if (listing.provider.verificationStatus !== "VERIFIED") throw new BookingError(409, "PROVIDER_NOT_VERIFIED", "This provider is not eligible to accept bookings.");
  const details = listing.shortTermDetails;
  const duration = (endAt.getTime() - startAt.getTime()) / 3_600_000;
  const units = details.durationUnit === "HOUR" ? duration : duration / 24;
  if ((details.minimumDuration !== null && units < details.minimumDuration) || (details.maximumDuration !== null && units > details.maximumDuration)) throw new BookingError(422, "INVALID_DURATION", "The selected period is outside this listing's duration limits.");
  if (listing.blockedPeriods.length || listing.bookings.length) fail("This time is no longer available.");
  if (!listing.availabilityRules.length || !isWithinAvailabilityRules(startAt, endAt, listing.availabilityRules.filter((rule) => rule.isAvailable))) fail("The selected period is outside the listing's availability schedule.");
  return { listing, units };
}

export async function getAvailability(listingId: string, startAt: Date, endAt: Date) {
  try { const { units } = await checkAvailability(listingId, startAt, endAt); return { available: true, totalPrice: new Prisma.Decimal(units).mul((await prisma.listing.findUniqueOrThrow({ where: { id: listingId }, select: { price: true } })).price).toDecimalPlaces(2).toString(), currency: "BDT" }; }
  catch (error) { if (error instanceof BookingError && error.status === 409) return { available: false, reason: error.message }; throw error; }
}

export async function createBooking(user: BookingUser, input: { listingId: string; startAt: Date; endAt: Date; guestCount: number }, idempotencyKey?: string) {
  if (!user.roles.includes(UserRole.CUSTOMER)) throw new BookingError(403, "FORBIDDEN", "A customer role is required to book a listing.");
  if (idempotencyKey && !/^[\w-]{8,40}$/.test(idempotencyKey)) throw new BookingError(400, "VALIDATION_ERROR", "Invalid idempotency key.");
  const existing = idempotencyKey ? await prisma.booking.findFirst({ where: { customerId: user.id, bookingReference: idempotencyKey }, include: bookingInclude }) : null;
  if (existing) return serialize(existing);
  await expireAndCompleteBookings();
  const { listing, units } = await checkAvailability(input.listingId, input.startAt, input.endAt);
  const details = listing.shortTermDetails!;
  if (!Number.isInteger(input.guestCount) || input.guestCount < 1 || (details.capacity !== null && input.guestCount > details.capacity)) throw new BookingError(422, "CAPACITY_EXCEEDED", "Guest count must fit the listing capacity.");
  const total = new Prisma.Decimal(units).mul(listing.price).toDecimalPlaces(2);
  try {
    const booking = await prisma.$transaction(async (tx) => {
      const created = await tx.booking.create({ data: { bookingReference: idempotencyKey ?? `RN-${randomUUID().slice(0, 12).toUpperCase()}`, listingId: listing.id, customerId: user.id, startAt: input.startAt, endAt: input.endAt, guestCount: input.guestCount, totalPrice: total, currency: "BDT", status: "PENDING_PROVIDER", expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) }, include: bookingInclude });
      await tx.notification.createMany({ data: [{ userId: user.id, title: "Booking request sent", message: `Your request for ${listing.title} is waiting for provider approval.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: created.id }, { userId: listing.provider.userId, title: "New booking request", message: `A customer requested ${listing.title}.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: created.id }] });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return serialize(booking);
  } catch (error) {
    if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const retried = await prisma.booking.findUnique({ where: { bookingReference: idempotencyKey }, include: bookingInclude });
      if (retried?.customerId === user.id) return serialize(retried);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2004" || error.code === "P2034")) fail("This time was just booked. Choose another period.");
    throw error;
  }
}

export async function listBookings(user: BookingUser, providerView = false) {
  const where = providerView ? { listing: { provider: { userId: user.id } } } : { customerId: user.id };
  const bookings = await prisma.booking.findMany({ where, include: bookingInclude, orderBy: { createdAt: "desc" }, take: 100 });
  return bookings.map(serialize);
}

export async function getBooking(user: BookingUser, id: string) {
  const access = [];
  if (user.roles.includes(UserRole.CUSTOMER)) access.push({ customerId: user.id });
  if (isProvider(user)) access.push({ listing: { provider: { userId: user.id } } });
  const booking = await prisma.booking.findFirst({ where: { id, OR: access }, include: bookingInclude });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  return serialize(booking);
}

export async function listBookingNotifications(user: BookingUser) {
  return prisma.notification.findMany({ where: { userId: user.id, notificationType: NotificationType.BOOKING }, orderBy: { createdAt: "desc" }, take: 20 });
}

export async function markBookingNotificationRead(user: BookingUser, id: string) {
  const result = await prisma.notification.updateMany({ where: { id, userId: user.id, notificationType: NotificationType.BOOKING }, data: { isRead: true } });
  if (!result.count) throw new BookingError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
}

export async function decideBooking(user: BookingUser, id: string, decision: "approve" | "reject") {
  const booking = await prisma.booking.findFirst({ where: { id, listing: { provider: { userId: user.id } } }, include: bookingInclude });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (booking.status !== "PENDING_PROVIDER" || !booking.expiresAt || booking.expiresAt <= new Date()) throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This request is no longer pending.");
  const status = decision === "approve" ? "CONFIRMED" : "REJECTED";
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({ where: { id, status: "PENDING_PROVIDER", expiresAt: { gt: new Date() } }, data: { status, providerResponseAt: new Date(), expiresAt: null } });
    if (!changed.count) throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This request has already changed.");
    const result = await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
    await tx.notification.create({ data: { userId: booking.customerId, title: decision === "approve" ? "Booking confirmed" : "Booking declined", message: `${booking.listing.title}: your request was ${decision === "approve" ? "approved" : "declined"}.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: id } });
    return result;
  });
  return serialize(updated);
}

export async function cancelBooking(user: BookingUser, id: string, reason?: string) {
  const booking = await prisma.booking.findFirst({ where: { id, customerId: user.id }, include: bookingInclude });
  if (!booking) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (!["PENDING_PROVIDER", "CONFIRMED"].includes(booking.status) || booking.startAt <= new Date() || (booking.status === "PENDING_PROVIDER" && booking.expiresAt && booking.expiresAt <= new Date())) throw new BookingError(409, "CANCELLATION_NOT_ALLOWED", "This booking can no longer be cancelled.");
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({ where: { id, status: booking.status, startAt: { gt: new Date() }, ...(booking.status === "PENDING_PROVIDER" ? { expiresAt: { gt: new Date() } } : {}) }, data: { status: "CANCELLED", expiresAt: null } });
    if (!changed.count) throw new BookingError(409, "BOOKING_STATE_CONFLICT", "This booking has already changed.");
    await tx.bookingCancellation.create({ data: { bookingId: id, requestedBy: user.id, reason: reason ?? null, status: CancellationStatus.COMPLETED, decisionNote: "Customer cancellation before start; no fee or refund applies.", decidedAt: new Date() } });
    await tx.notification.createMany({ data: [{ userId: booking.customerId, title: "Booking cancelled", message: `Your booking for ${booking.listing.title} has been cancelled.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: id }, { userId: booking.listing.provider.userId, title: "Booking cancelled", message: `A customer cancelled their booking for ${booking.listing.title}.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: id }] });
    return tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
  });
  return serialize(updated);
}

export async function expireAndCompleteBookings() {
  const now = new Date();
  const expired = await prisma.booking.findMany({ where: { status: "PENDING_PROVIDER", expiresAt: { lte: now } }, select: { id: true, customerId: true, listing: { select: { title: true, provider: { select: { userId: true } } } } } });
  if (expired.length) await prisma.$transaction(async (tx) => {
    for (const booking of expired) {
      const changed = await tx.booking.updateMany({ where: { id: booking.id, status: "PENDING_PROVIDER", expiresAt: { lte: now } }, data: { status: "EXPIRED", expiresAt: null } });
      if (changed.count) await tx.notification.createMany({ data: [booking.customerId, booking.listing.provider.userId].map((userId) => ({ userId, title: "Booking request expired", message: `The request for ${booking.listing.title} expired without a decision.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: booking.id })) });
    }
  });
  const completed = await prisma.booking.findMany({ where: { status: "CONFIRMED", endAt: { lte: now } }, select: { id: true, customerId: true, listing: { select: { title: true, provider: { select: { userId: true } } } } } });
  if (completed.length) await prisma.$transaction(async (tx) => {
    for (const booking of completed) {
      const changed = await tx.booking.updateMany({ where: { id: booking.id, status: "CONFIRMED", endAt: { lte: now } }, data: { status: "COMPLETED" } });
      if (changed.count) await tx.notification.createMany({ data: [booking.customerId, booking.listing.provider.userId].map((userId) => ({ userId, title: "Booking completed", message: `Your booking for ${booking.listing.title} is complete.`, notificationType: NotificationType.BOOKING, relatedEntityType: "BOOKING", relatedEntityId: booking.id })) });
    }
  });
}

export function isProvider(user: BookingUser) { return user.roles.includes(UserRole.PROVIDER) && user.providerProfile?.verificationStatus === "VERIFIED"; }
