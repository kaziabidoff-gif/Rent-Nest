import {
  addDays,
  dateKeyOf,
  datesOfMonth,
  instantFor,
  type DateKey,
  type MonthKey,
} from "./availability.dhaka-time";
import { windowsFor, type WeeklyWindows } from "./availability.rules";
import { buildDaySlots, latestBookableStart, overlaps, type Interval } from "./availability.slots";

export type SlotDayStatus =
  "AVAILABLE" | "LIMITED" | "FULL" | "BLOCKED" | "CLOSED" | "PAST" | "OUT_OF_RANGE";
export type StayDayStatus = "AVAILABLE" | "BOOKED" | "BLOCKED" | "CLOSED" | "PAST" | "OUT_OF_RANGE";
export type SlotDay = {
  date: DateKey;
  status: SlotDayStatus;
  openSlots: number;
  totalSlots: number;
};
export type StayDay = { date: DateKey; status: StayDayStatus };

type Common = {
  now: Date;
  weekly: WeeklyWindows;
  bookings: Interval[];
  blocked: Interval[];
  maxAdvanceDays?: number;
};

/** Per-day summary for listings booked by time slot (hourly venues, long-term visits). */
export function buildSlotMonth(
  month: MonthKey,
  input: Common & { slotMinutes: number },
): SlotDay[] {
  const today = dateKeyOf(input.now);
  const limit = latestBookableStart(input.now, input.maxAdvanceDays);
  return datesOfMonth(month).map((date) => {
    if (date < today) return { date, status: "PAST", openSlots: 0, totalSlots: 0 };
    if (instantFor(date) > limit)
      return { date, status: "OUT_OF_RANGE", openSlots: 0, totalSlots: 0 };
    if (windowsFor(date, input.weekly).length === 0)
      return { date, status: "CLOSED", openSlots: 0, totalSlots: 0 };
    const slots = buildDaySlots(date, input);
    const open = slots.filter((slot) => slot.status === "AVAILABLE").length;
    const upcoming = slots.filter((slot) => slot.status !== "PAST");
    let status: SlotDayStatus;
    if (upcoming.length === 0) status = "PAST";
    else if (open === 0)
      status = upcoming.every((slot) => slot.status === "BLOCKED")
        ? "BLOCKED"
        : upcoming.every((slot) => slot.status === "OUT_OF_RANGE")
          ? "OUT_OF_RANGE"
          : "FULL";
    else status = open === upcoming.length ? "AVAILABLE" : "LIMITED";
    return { date, status, openSlots: open, totalSlots: slots.length };
  });
}

/** The interval a single night/day occupies: from this date's check-in to the next date's check-out. */
export function stayUnit(date: DateKey, checkInMinutes: number, checkOutMinutes: number): Interval {
  return {
    startAt: instantFor(date, checkInMinutes),
    endAt: instantFor(addDays(date, 1), checkOutMinutes),
  };
}

/** Per-date status for stays. A date is AVAILABLE when its occupancy unit is open and free. */
export function buildStayMonth(
  month: MonthKey,
  input: Common & { checkInMinutes: number; checkOutMinutes: number },
): StayDay[] {
  const today = dateKeyOf(input.now);
  const limit = latestBookableStart(input.now, input.maxAdvanceDays);
  return datesOfMonth(month).map((date) => {
    const unit = stayUnit(date, input.checkInMinutes, input.checkOutMinutes);
    if (date < today || unit.startAt <= input.now) return { date, status: "PAST" };
    if (unit.startAt > limit) return { date, status: "OUT_OF_RANGE" };
    if (windowsFor(date, input.weekly).length === 0) return { date, status: "CLOSED" };
    if (input.blocked.some((block) => overlaps(unit, block))) return { date, status: "BLOCKED" };
    if (input.bookings.some((booking) => overlaps(unit, booking)))
      return { date, status: "BOOKED" };
    return { date, status: "AVAILABLE" };
  });
}

/**
 * Server-side stay check shared by booking creation: every occupied date (from the check-in date up to, but not
 * including, the check-out date) must be open on the weekly schedule. Returns a reason or null.
 */
export function validateStayDays(startAt: Date, endAt: Date, weekly: WeeklyWindows): string | null {
  const first = dateKeyOf(startAt);
  const last = dateKeyOf(endAt);
  for (let date = first; date < last; date = addDays(date, 1)) {
    if (windowsFor(date, weekly).length === 0)
      return "The listing is closed on one of the selected days.";
  }
  return null;
}
