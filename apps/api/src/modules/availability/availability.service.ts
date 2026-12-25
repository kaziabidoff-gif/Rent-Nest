import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { createAgendaService } from "./availability.agenda-service";
import { intervalsBetween } from "./availability.busy-times";
import {
  buildSlotMonth,
  buildStayMonth,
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
import { MAX_ADVANCE_DAYS, MAX_CALENDAR_SPAN_MONTHS } from "./availability.engine-config";
import { AvailabilityError } from "./availability.errors";
import { createHostAvailabilityService } from "./availability.host-service";
import { bookableFrom, loadPublishedListing, readiness } from "./availability.listing-loader";
import { buildDaySlots } from "./availability.slots";

const DAY_MS = 86_400_000;

/** The public calendar and time slots, plus the host and agenda parts in one object. */
export function createAvailabilityService(db: PrismaClient = prisma) {
  return {
    ...createHostAvailabilityService(db),
    ...createAgendaService(db),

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
      const { listing, mode, weekly } = await loadPublishedListing(db, listingId);
      const months = Array.from({ length: span }, (_, index) => addMonths(month, index));
      const first = datesOfMonth(months[0])[0];
      const last = datesOfMonth(months[months.length - 1]).at(-1) as DateKey;
      const { bookings, blocked } = await intervalsBetween(
        db,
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
      const { listing, mode, weekly } = await loadPublishedListing(db, listingId);
      if (mode.mode === "STAYS")
        throw new AvailabilityError(
          400,
          "NOT_A_SLOT_LISTING",
          "This listing is booked by dates, not time slots.",
        );
      const { bookings, blocked, sessions } = await intervalsBetween(
        db,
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
  };
}

export type AvailabilityService = ReturnType<typeof createAvailabilityService>;
export const availabilityService = createAvailabilityService();
