import { BookingStatus, type PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { ACTIVE_BOOKINGS, RESERVING_VISITS, VISIT_MS } from "./availability.busy-times";
import {
  addDays,
  datesOfMonth,
  instantFor,
  isMonthKey,
  type MonthKey,
} from "./availability.dhaka-time";
import { AvailabilityError } from "./availability.errors";
import { buildIcs } from "./availability.ics";
import { isVerifiedProvider } from "./availability.provider";

/** The host's month at a glance, and the calendar file for one booking. */
export function createAgendaService(db: PrismaClient = prisma) {
  return {
    async getAgenda(user: BookingUser, month: MonthKey, listingId?: string) {
      if (!isVerifiedProvider(user))
        throw new AvailabilityError(403, "FORBIDDEN", "A verified provider account is required.");
      if (!isMonthKey(month))
        throw new AvailabilityError(400, "VALIDATION_ERROR", "month must be YYYY-MM.");
      const dates = datesOfMonth(month);
      const from = instantFor(dates[0]);
      const to = instantFor(addDays(dates[dates.length - 1], 1));
      const listings = await db.listing.findMany({
        where: { provider: { userId: user.id }, status: { not: "ARCHIVED" } },
        select: {
          id: true,
          title: true,
          listingType: true,
          _count: { select: { availabilityRules: true } },
        },
        orderBy: { title: "asc" },
        take: 200,
      });
      const ids = listingId
        ? listings.filter((listing) => listing.id === listingId).map((listing) => listing.id)
        : listings.map((listing) => listing.id);
      if (listingId && !ids.length)
        throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
      const [bookings, blocks, visits] = await Promise.all([
        db.booking.findMany({
          where: {
            listingId: { in: ids },
            status: { in: ACTIVE_BOOKINGS },
            startAt: { lt: to },
            endAt: { gt: from },
          },
          select: {
            id: true,
            listingId: true,
            startAt: true,
            endAt: true,
            status: true,
            guestCount: true,
            customer: { select: { firstName: true, lastName: true } },
          },
          orderBy: { startAt: "asc" },
          take: 500,
        }),
        db.blockedPeriod.findMany({
          where: { listingId: { in: ids }, startAt: { lt: to }, endAt: { gt: from } },
          select: { id: true, listingId: true, startAt: true, endAt: true, reason: true },
          orderBy: { startAt: "asc" },
          take: 500,
        }),
        db.propertyVisit.findMany({
          where: {
            providerId: user.id,
            status: { in: RESERVING_VISITS },
            scheduledAt: { gte: from, lt: to },
            ...(listingId ? { inquiry: { listingId } } : {}),
          },
          select: {
            id: true,
            scheduledAt: true,
            status: true,
            inquiry: { select: { listingId: true } },
          },
          orderBy: { scheduledAt: "asc" },
          take: 500,
        }),
      ]);
      return {
        month,
        timezone: "Asia/Dhaka",
        listings: listings.map((listing) => ({
          id: listing.id,
          title: listing.title,
          listingType: listing.listingType,
          hasHours: listing._count.availabilityRules > 0,
        })),
        events: [
          ...bookings.map((booking) => ({
            kind: "BOOKING" as const,
            id: booking.id,
            listingId: booking.listingId,
            startAt: booking.startAt.toISOString(),
            endAt: booking.endAt.toISOString(),
            status: booking.status,
            guestCount: booking.guestCount,
            customerName: `${booking.customer.firstName} ${booking.customer.lastName}`.trim(),
          })),
          ...blocks.map((block) => ({
            kind: "BLOCK" as const,
            id: block.id,
            listingId: block.listingId,
            startAt: block.startAt.toISOString(),
            endAt: block.endAt.toISOString(),
            reason: block.reason,
          })),
          ...visits.map((visit) => ({
            kind: "VISIT" as const,
            id: visit.id,
            listingId: visit.inquiry.listingId,
            startAt: visit.scheduledAt.toISOString(),
            endAt: new Date(visit.scheduledAt.getTime() + VISIT_MS).toISOString(),
            status: visit.status,
          })),
        ].sort((a, b) => a.startAt.localeCompare(b.startAt)),
      };
    },

    async getBookingIcs(user: BookingUser, bookingId: string, now = new Date()) {
      const booking = await db.booking.findFirst({
        where: {
          id: bookingId,
          status: BookingStatus.CONFIRMED,
          OR: [
            { customerId: user.id },
            ...(isVerifiedProvider(user) ? [{ listing: { provider: { userId: user.id } } }] : []),
          ],
        },
        select: {
          id: true,
          bookingReference: true,
          startAt: true,
          endAt: true,
          guestCount: true,
          listing: {
            select: {
              title: true,
              area: true,
              city: true,
              address: true,
              experienceDetails: { select: { meetingPoint: true } },
            },
          },
        },
      });
      if (!booking)
        throw new AvailabilityError(404, "BOOKING_NOT_FOUND", "A confirmed booking was not found.");
      const meeting = booking.listing.experienceDetails
        ? [booking.listing.experienceDetails.meetingPoint, booking.listing.address]
        : [];
      const location = [...meeting, booking.listing.area, booking.listing.city]
        .filter(Boolean)
        .join(", ");
      const text = buildIcs({
        uid: `booking-${booking.id}@rentnest`,
        summary: `${booking.listing.title} (Rent & Nest)`,
        description: `Booking ${booking.bookingReference}\nGuests: ${booking.guestCount}\nTimes are Asia/Dhaka (UTC+6).`,
        location,
        startAt: booking.startAt,
        endAt: booking.endAt,
        now,
      });
      return { filename: `rent-nest-${booking.bookingReference}.ics`, text };
    },
  };
}
