import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { activeBookings, RESERVING_VISITS, VISIT_MS } from "./availability.busy-times";
import { validateStayDays } from "./availability.calendar";
import { formatMinutes } from "./availability.dhaka-time";
import { AvailabilityError } from "./availability.errors";
import { modeForExperience, modeForShortTerm, type ListingMode } from "./availability.listing-mode";
import { requireProvider } from "./availability.provider";
import {
  hasAnyHours,
  minutesToStoredTime,
  weeklyWindows,
  type WeeklyWindows,
} from "./availability.rules";
import { validateSlotSpan } from "./availability.slots";
import type { BlockInput, WeeklyDay } from "./availability.validation";

const MAX_UPCOMING_BLOCKS = 200;

type ShortTerm = Parameters<typeof modeForShortTerm>[0] | null;
type Experience = Parameters<typeof modeForExperience>[0] | null;

/** Long-term homes are only visited, never booked, so they have no booking mode. */
function bookingModeOf(listing: {
  shortTermDetails: ShortTerm;
  experienceDetails: Experience;
}): ListingMode | null {
  if (listing.shortTermDetails) return modeForShortTerm(listing.shortTermDetails);
  if (listing.experienceDetails) return modeForExperience(listing.experienceDetails);
  return null;
}

/** New hours never cancel a booking; the host is only warned about the ones that no longer fit. */
function countBookingsOutsideHours(
  bookings: Array<{ startAt: Date; endAt: Date }>,
  mode: ListingMode | null,
  weekly: WeeklyWindows,
) {
  if (!mode || mode.mode === "VISITS") return 0;
  return bookings.filter((booking) => {
    if (mode.mode === "STAYS")
      return validateStayDays(booking.startAt, booking.endAt, weekly) !== null;
    const problem = validateSlotSpan(
      booking.startAt,
      booking.endAt,
      weekly,
      mode.slotMinutes,
      mode.fixedSession,
    );
    return problem !== null;
  }).length;
}

/** What a host can see and change about one listing's opening hours and blocked periods. */
export function createHostAvailabilityService(db: PrismaClient = prisma) {
  return {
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
      const outside = countBookingsOutsideHours(future, bookingModeOf(listing), weekly);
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
  };
}
