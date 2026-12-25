import { BookingStatus, VisitStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { sessionSeatsBetween, type SessionSeats } from "../experiences/experiences.seats";
import {
  buildSlotMonth,
  buildStayMonth,
  validateStayDays,
  type SlotDay,
  type StayDay,
} from "./availability.calendar";
import {
  addDays,
  addMonths,
  datesOfMonth,
  formatMinutes,
  instantFor,
  isDateKey,
  isMonthKey,
  type DateKey,
  type MonthKey,
} from "./availability.dhaka-time";
import {
  MAX_ADVANCE_DAYS,
  MAX_CALENDAR_SPAN_MONTHS,
  VISIT_SLOT_MINUTES,
} from "./availability.engine-config";
import { AvailabilityError } from "./availability.errors";
import { buildIcs } from "./availability.ics";
import {
  modeForExperience,
  modeForShortTerm,
  visitMode,
  type ListingMode,
} from "./availability.listing-mode";
import {
  hasAnyHours,
  minutesToStoredTime,
  weeklyWindows,
  type WeeklyWindows,
} from "./availability.rules";
import { buildDaySlots, validateSlotSpan, type Interval } from "./availability.slots";
import type { BlockInput, WeeklyDay } from "./availability.validation";

const ACTIVE_BOOKINGS: BookingStatus[] = [BookingStatus.PENDING_PROVIDER, BookingStatus.CONFIRMED];
/** Bookings that hold their time: accepted, waiting for the host, or waiting for a payment that is not overdue. */
const activeBookings = (now: Date): Prisma.BookingWhereInput => ({
  OR: [
    { status: { in: ACTIVE_BOOKINGS } },
    { status: BookingStatus.AWAITING_PAYMENT, expiresAt: { gt: now } },
  ],
});
const RESERVING_VISITS: VisitStatus[] = [
  VisitStatus.REQUESTED,
  VisitStatus.APPROVED,
  VisitStatus.RESCHEDULE_REQUESTED,
  VisitStatus.RESCHEDULE_PROPOSED,
  VisitStatus.CANCELLATION_REQUESTED,
];
const VISIT_MS = VISIT_SLOT_MINUTES * 60_000;
const DAY_MS = 86_400_000;
const MAX_UPCOMING_BLOCKS = 200;

const listingInclude = {
  shortTermDetails: true,
  experienceDetails: true,
  provider: { select: { userId: true, verificationStatus: true } },
  availabilityRules: true,
} as const;

function isVerifiedProvider(user: BookingUser) {
  return user.roles.includes("PROVIDER") && user.providerProfile?.verificationStatus === "VERIFIED";
}
function requireProvider(user: BookingUser) {
  if (!user.roles.includes("PROVIDER"))
    throw new AvailabilityError(403, "FORBIDDEN", "A provider account is required.");
}
function visitIntervals(visits: Array<{ scheduledAt: Date; proposedAt: Date | null }>): Interval[] {
  return visits.flatMap((visit) =>
    [visit.scheduledAt, ...(visit.proposedAt ? [visit.proposedAt] : [])].map((startAt) => ({
      startAt,
      endAt: new Date(startAt.getTime() + VISIT_MS),
    })),
  );
}

export function createAvailabilityService(db: PrismaClient = prisma) {
  async function loadPublishedListing(listingId: string) {
    const listing = await db.listing.findFirst({
      where: { id: listingId, status: "PUBLISHED" },
      include: listingInclude,
    });
    if (!listing) throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
    let mode: ListingMode;
    if (listing.listingType === "SHORT_TERM") {
      if (!listing.shortTermDetails)
        throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
      mode = modeForShortTerm(listing.shortTermDetails);
    } else if (listing.listingType === "EXPERIENCE") {
      if (!listing.experienceDetails)
        throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
      mode = modeForExperience(listing.experienceDetails);
    } else mode = visitMode;
    return { listing, mode, weekly: weeklyWindows(listing.availabilityRules) };
  }

  type LoadedListing = Awaited<ReturnType<typeof loadPublishedListing>>["listing"];
  /** An experience closes a start time when it is full, called off, or cut across by a session of another length. */
  function closedBySeats(sessions: SessionSeats[], durationMinutes: number) {
    const sameLength = (session: SessionSeats) =>
      session.endAt.getTime() - session.startAt.getTime() === durationMinutes * 60_000;
    return {
      bookings: sessions.filter(
        (session) =>
          !session.cancelled &&
          (session.seatsLeft === 0 || (session.seatsTaken > 0 && !sameLength(session))),
      ),
      cancelled: sessions.filter((session) => session.cancelled),
    };
  }

  async function intervalsBetween(listing: LoadedListing, from: Date, to: Date, now: Date) {
    if (listing.experienceDetails) {
      const { maxGuests, durationMinutes } = listing.experienceDetails;
      const [sessions, blocks] = await Promise.all([
        sessionSeatsBetween(db, { id: listing.id, maxGuests }, from, to, now),
        db.blockedPeriod.findMany({
          where: { listingId: listing.id, startAt: { lt: to }, endAt: { gt: from } },
          select: { startAt: true, endAt: true },
        }),
      ]);
      const { bookings, cancelled } = closedBySeats(sessions, durationMinutes);
      return {
        bookings: bookings as Interval[],
        blocked: [...blocks, ...cancelled] as Interval[],
        sessions,
      };
    }
    const [bookings, blocks, visits] = await Promise.all([
      db.booking.findMany({
        where: {
          listingId: listing.id,
          ...activeBookings(now),
          startAt: { lt: to },
          endAt: { gt: from },
        },
        select: { startAt: true, endAt: true },
      }),
      db.blockedPeriod.findMany({
        where: { listingId: listing.id, startAt: { lt: to }, endAt: { gt: from } },
        select: { startAt: true, endAt: true },
      }),
      listing.listingType === "LONG_TERM"
        ? db.propertyVisit.findMany({
            where: {
              providerId: listing.provider.userId,
              status: { in: RESERVING_VISITS },
              OR: [
                { scheduledAt: { lt: to, gt: new Date(from.getTime() - VISIT_MS) } },
                { proposedAt: { lt: to, gt: new Date(from.getTime() - VISIT_MS) } },
              ],
            },
            select: { scheduledAt: true, proposedAt: true },
          })
        : Promise.resolve([]),
    ]);
    return {
      bookings: [...bookings, ...visitIntervals(visits)] as Interval[],
      blocked: blocks as Interval[],
      sessions: [] as SessionSeats[],
    };
  }

  /** Experiences stop taking guests some time before the start, so "now" moves forward by that much for them. */
  const bookableFrom = (listing: LoadedListing, now: Date) =>
    new Date(now.getTime() + (listing.experienceDetails?.cutoffMinutes ?? 0) * 60_000);

  function readiness(listing: { provider: { verificationStatus: string } }, weekly: WeeklyWindows) {
    if (listing.provider.verificationStatus !== "VERIFIED")
      return { open: false, reason: "PROVIDER_NOT_VERIFIED" as const };
    if (!hasAnyHours(weekly)) return { open: false, reason: "NO_HOURS" as const };
    return { open: true, reason: null };
  }

  return {
    async getCalendar(listingId: string, month: MonthKey, span: number, now = new Date()) {
      if (
        !isMonthKey(month) ||
        !Number.isInteger(span) ||
        span < 1 ||
        span > MAX_CALENDAR_SPAN_MONTHS
      )
        throw new AvailabilityError(
          400,
          "VALIDATION_ERROR",
          `month must be YYYY-MM and span 1-${MAX_CALENDAR_SPAN_MONTHS}.`,
        );
      const { listing, mode, weekly } = await loadPublishedListing(listingId);
      const months = Array.from({ length: span }, (_, index) => addMonths(month, index));
      const first = datesOfMonth(months[0])[0];
      const last = datesOfMonth(months[months.length - 1]).at(-1) as DateKey;
      const { bookings, blocked } = await intervalsBetween(
        listing,
        new Date(instantFor(first).getTime() - DAY_MS),
        new Date(instantFor(last).getTime() + 2 * DAY_MS),
        now,
      );
      const common = {
        now: bookableFrom(listing, now),
        weekly,
        bookings,
        blocked,
        maxAdvanceDays: MAX_ADVANCE_DAYS,
      };
      const days: Array<SlotDay | StayDay> = [];
      for (const key of months) {
        days.push(
          ...(mode.mode === "STAYS"
            ? buildStayMonth(key, {
                ...common,
                checkInMinutes: mode.checkInMinutes,
                checkOutMinutes: mode.checkOutMinutes,
              })
            : buildSlotMonth(key, { ...common, slotMinutes: mode.slotMinutes })),
        );
      }
      const state = readiness(listing, weekly);
      return {
        listingId: listing.id,
        timezone: "Asia/Dhaka",
        mode: mode.mode,
        unit: mode.mode === "VISITS" ? null : mode.unit,
        slotMinutes: mode.mode === "STAYS" ? null : mode.slotMinutes,
        fixedSession: mode.mode === "STAYS" ? null : mode.fixedSession,
        minUnits: mode.mode === "VISITS" ? null : mode.minUnits,
        maxUnits: mode.mode === "VISITS" ? null : mode.maxUnits,
        checkInTime: mode.mode === "STAYS" ? formatMinutes(mode.checkInMinutes) : null,
        checkOutTime: mode.mode === "STAYS" ? formatMinutes(mode.checkOutMinutes) : null,
        maxAdvanceDays: MAX_ADVANCE_DAYS,
        openForBooking: state.open,
        closedReason: state.reason,
        days,
      };
    },

    async getSlots(listingId: string, date: DateKey, now = new Date()) {
      if (!isDateKey(date))
        throw new AvailabilityError(400, "VALIDATION_ERROR", "date must be YYYY-MM-DD.");
      const { listing, mode, weekly } = await loadPublishedListing(listingId);
      if (mode.mode === "STAYS")
        throw new AvailabilityError(
          400,
          "NOT_A_SLOT_LISTING",
          "This listing is booked by dates, not time slots.",
        );
      const { bookings, blocked, sessions } = await intervalsBetween(
        listing,
        instantFor(date),
        instantFor(addDays(date, 1)),
        now,
      );
      const daySlots = buildDaySlots(date, {
        now: bookableFrom(listing, now),
        weekly,
        slotMinutes: mode.slotMinutes,
        bookings,
        blocked,
        maxAdvanceDays: MAX_ADVANCE_DAYS,
      });
      const seats = new Map(
        sessions.map((session) => [session.startAt.toISOString(), session.seatsLeft]),
      );
      const maxGuests = listing.experienceDetails?.maxGuests;
      const slots =
        maxGuests === undefined
          ? daySlots
          : daySlots.map((slot) => ({
              ...slot,
              seatsLeft: slot.status === "AVAILABLE" ? (seats.get(slot.startAt) ?? maxGuests) : 0,
            }));
      const state = readiness(listing, weekly);
      return {
        listingId: listing.id,
        date,
        timezone: "Asia/Dhaka",
        slotMinutes: mode.slotMinutes,
        fixedSession: mode.fixedSession,
        minUnits: mode.mode === "SLOTS" ? mode.minUnits : null,
        maxUnits: mode.mode === "SLOTS" ? mode.maxUnits : null,
        openForBooking: state.open,
        closedReason: state.reason,
        slots,
      };
    },

    async getProviderAvailability(user: BookingUser, listingId: string, now = new Date()) {
      requireProvider(user);
      const listing = await db.listing.findFirst({
        where: { id: listingId, provider: { userId: user.id } },
        include: {
          availabilityRules: true,
          blockedPeriods: {
            where: { endAt: { gt: now } },
            orderBy: { startAt: "asc" },
            take: MAX_UPCOMING_BLOCKS,
          },
        },
      });
      if (!listing) throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
      const weekly = weeklyWindows(listing.availabilityRules);
      return {
        listing: {
          id: listing.id,
          title: listing.title,
          listingType: listing.listingType,
          status: listing.status,
        },
        timezone: "Asia/Dhaka",
        weekly: weekly.map((windows, dayOfWeek) => ({
          dayOfWeek,
          windows: windows.map((window) => ({
            start: formatMinutes(window.start),
            end: window.end >= 1440 ? "24:00" : formatMinutes(window.end),
          })),
        })),
        blocked: listing.blockedPeriods.map((block) => ({
          id: block.id,
          startAt: block.startAt.toISOString(),
          endAt: block.endAt.toISOString(),
          reason: block.reason,
        })),
        hasHours: hasAnyHours(weekly),
      };
    },

    async setWeeklyHours(
      user: BookingUser,
      listingId: string,
      days: WeeklyDay[],
      now = new Date(),
    ) {
      requireProvider(user);
      const listing = await db.listing.findFirst({
        where: { id: listingId, provider: { userId: user.id } },
        include: { shortTermDetails: true, experienceDetails: true },
      });
      if (!listing) throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
      const rows = days.flatMap((day) =>
        day.windows.map((window) => ({
          listingId,
          dayOfWeek: day.dayOfWeek,
          startTime: minutesToStoredTime(window.start),
          endTime: minutesToStoredTime(window.end),
          isAvailable: true,
        })),
      );
      await db.$transaction([
        db.availabilityRule.deleteMany({ where: { listingId } }),
        db.availabilityRule.createMany({ data: rows }),
      ]);
      const weekly = weeklyWindows(rows);
      const future = await db.booking.findMany({
        where: { listingId, ...activeBookings(now), endAt: { gt: now } },
        select: { startAt: true, endAt: true },
        take: 500,
      });
      const mode = listing.shortTermDetails
        ? modeForShortTerm(listing.shortTermDetails)
        : listing.experienceDetails
          ? modeForExperience(listing.experienceDetails)
          : null;
      const outside = future.filter((booking) =>
        !mode
          ? false
          : mode.mode === "STAYS"
            ? validateStayDays(booking.startAt, booking.endAt, weekly) !== null
            : mode.mode === "SLOTS"
              ? validateSlotSpan(
                  booking.startAt,
                  booking.endAt,
                  weekly,
                  mode.slotMinutes,
                  mode.fixedSession,
                ) !== null
              : false,
      ).length;
      return {
        ...(await this.getProviderAvailability(user, listingId, now)),
        warnings: { bookingsOutsideHours: outside },
      };
    },

    async addBlockedPeriod(
      user: BookingUser,
      listingId: string,
      input: BlockInput,
      now = new Date(),
    ) {
      requireProvider(user);
      const listing = await db.listing.findFirst({
        where: { id: listingId, provider: { userId: user.id } },
        select: { id: true, listingType: true },
      });
      if (!listing) throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
      const upcoming = await db.blockedPeriod.count({ where: { listingId, endAt: { gt: now } } });
      if (upcoming >= MAX_UPCOMING_BLOCKS)
        throw new AvailabilityError(
          422,
          "TOO_MANY_BLOCKS",
          "Remove some old blocked periods before adding more.",
        );
      const [bookings, visits] = await Promise.all([
        db.booking.count({
          where: {
            listingId,
            ...activeBookings(now),
            startAt: { lt: input.endAt },
            endAt: { gt: input.startAt },
          },
        }),
        listing.listingType === "LONG_TERM"
          ? db.propertyVisit.count({
              where: {
                inquiry: { listingId },
                status: { in: RESERVING_VISITS },
                scheduledAt: { lt: input.endAt, gt: new Date(input.startAt.getTime() - VISIT_MS) },
              },
            })
          : Promise.resolve(0),
      ]);
      const conflicts = bookings + visits;
      if (conflicts > 0)
        throw new AvailabilityError(
          409,
          "BLOCK_CONFLICTS_BOOKING",
          `This period overlaps ${conflicts} ${bookings ? "booking" : "visit"}${conflicts === 1 ? "" : "s"}. Decide those first, then block the dates.`,
          { bookings, visits },
        );
      const block = await db.blockedPeriod.create({
        data: { listingId, startAt: input.startAt, endAt: input.endAt, reason: input.reason },
      });
      return {
        id: block.id,
        startAt: block.startAt.toISOString(),
        endAt: block.endAt.toISOString(),
        reason: block.reason,
      };
    },

    async removeBlockedPeriod(user: BookingUser, listingId: string, blockId: string) {
      requireProvider(user);
      const result = await db.blockedPeriod.deleteMany({
        where: { id: blockId, listingId, listing: { provider: { userId: user.id } } },
      });
      if (!result.count)
        throw new AvailabilityError(404, "BLOCK_NOT_FOUND", "Blocked period not found.");
    },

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

export type AvailabilityService = ReturnType<typeof createAvailabilityService>;
export const availabilityService = createAvailabilityService();
