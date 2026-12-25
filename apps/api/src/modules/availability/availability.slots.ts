import { MAX_ADVANCE_DAYS } from "./availability.engine-config";
import { dateKeyOf, instantFor, minutesOf, type DateKey } from "./availability.dhaka-time";
import { windowsFor, type WeeklyWindows } from "./availability.rules";

export type Interval = { startAt: Date; endAt: Date };
export type SlotStatus = "AVAILABLE" | "BOOKED" | "BLOCKED" | "PAST" | "OUT_OF_RANGE";
export type Slot = { startAt: string; endAt: string; startMinutes: number; status: SlotStatus };

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export function overlaps(a: Interval, b: Interval): boolean {
  return a.startAt < b.endAt && a.endAt > b.startAt;
}

export function latestBookableStart(now: Date, maxAdvanceDays = MAX_ADVANCE_DAYS): Date {
  return new Date(now.getTime() + maxAdvanceDays * DAY_MS);
}

type DayInput = {
  now: Date;
  weekly: WeeklyWindows;
  slotMinutes: number;
  bookings: Interval[];
  blocked: Interval[];
  maxAdvanceDays?: number;
};

/**
 * Every slot of one day. Slots start at each window's opening time and step by `slotMinutes`; a slot that would
 * run past the window's end is not offered. Status priority: past, out of range, blocked, booked.
 */
export function buildDaySlots(dateKey: DateKey, input: DayInput): Slot[] {
  const { now, weekly, slotMinutes, bookings, blocked } = input;
  const limit = latestBookableStart(now, input.maxAdvanceDays);
  const slots: Slot[] = [];
  for (const window of windowsFor(dateKey, weekly)) {
    for (let start = window.start; start + slotMinutes <= window.end; start += slotMinutes) {
      const interval = {
        startAt: instantFor(dateKey, start),
        endAt: instantFor(dateKey, start + slotMinutes),
      };
      let status: SlotStatus = "AVAILABLE";
      if (interval.startAt <= now) status = "PAST";
      else if (interval.startAt > limit) status = "OUT_OF_RANGE";
      else if (blocked.some((block) => overlaps(interval, block))) status = "BLOCKED";
      else if (bookings.some((booking) => overlaps(interval, booking))) status = "BOOKED";
      slots.push({
        startAt: interval.startAt.toISOString(),
        endAt: interval.endAt.toISOString(),
        startMinutes: start,
        status,
      });
    }
  }
  return slots;
}

/**
 * Checks that a requested span is a whole number of slots, starts on the slot grid of a window and stays inside
 * that window on one Dhaka date. `fixedSession` means the listing sells one session length only.
 * Returns a user-facing reason, or null when the span is valid.
 */
export function validateSlotSpan(
  startAt: Date,
  endAt: Date,
  weekly: WeeklyWindows,
  slotMinutes: number,
  fixedSession: boolean,
): string | null {
  const key = dateKeyOf(startAt);
  const durationMinutes = (endAt.getTime() - startAt.getTime()) / MINUTE_MS;
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0)
    return "Choose a valid start and end time.";
  if (dateKeyOf(new Date(endAt.getTime() - 1)) !== key)
    return "A booking must start and end on the same day.";
  if (fixedSession ? durationMinutes !== slotMinutes : durationMinutes % slotMinutes !== 0) {
    return fixedSession
      ? `This listing is booked in ${slotMinutes}-minute sessions.`
      : `Choose a duration in steps of ${slotMinutes} minutes.`;
  }
  const startMinutes = minutesOf(startAt);
  const endMinutes = startMinutes + durationMinutes;
  const window = windowsFor(key, weekly).find(
    (candidate) => startMinutes >= candidate.start && endMinutes <= candidate.end,
  );
  if (!window) return "The selected time is outside the listing's opening hours.";
  if ((startMinutes - window.start) % slotMinutes !== 0)
    return "Choose one of the listed start times.";
  return null;
}
