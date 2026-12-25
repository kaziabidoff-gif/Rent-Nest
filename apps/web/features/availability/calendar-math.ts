/**
 * Pure calendar helpers for the availability UI. Everything is in Asia/Dhaka (UTC+6, no DST) and uses
 * `YYYY-MM-DD` date keys and `YYYY-MM` month keys, so it behaves the same on every server and browser.
 */
export type DateKey = string;
export type MonthKey = string;
export type DayStatus =
  "AVAILABLE" | "LIMITED" | "FULL" | "BOOKED" | "BLOCKED" | "CLOSED" | "PAST" | "OUT_OF_RANGE";
export type CalendarDay = {
  date: DateKey;
  status: DayStatus;
  openSlots?: number;
  totalSlots?: number;
};
export type SlotStatus = "AVAILABLE" | "BOOKED" | "BLOCKED" | "PAST" | "OUT_OF_RANGE";
export type Slot = {
  startAt: string;
  endAt: string;
  startMinutes: number;
  status: SlotStatus;
  /** Experiences only: free seats at this time. */ seatsLeft?: number;
};

/** Bangladesh's week starts on Saturday: Sat Sun Mon Tue Wed Thu Fri. Values are JS weekdays (0 = Sunday). */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const OFFSET_MINUTES = 360;

function parts(key: DateKey) {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month, day };
}

export function instantFor(key: DateKey, minutes = 0): Date {
  const { year, month, day } = parts(key);
  return new Date(Date.UTC(year, month - 1, day) + (minutes - OFFSET_MINUTES) * MINUTE_MS);
}

export function dateKeyOf(instant: Date): DateKey {
  return new Date(instant.getTime() + OFFSET_MINUTES * MINUTE_MS).toISOString().slice(0, 10);
}

export function minutesOf(instant: Date): number {
  const local = new Date(instant.getTime() + OFFSET_MINUTES * MINUTE_MS);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

export function todayKey(now = new Date()): DateKey {
  return dateKeyOf(now);
}

export function addDays(key: DateKey, days: number): DateKey {
  const { year, month, day } = parts(key);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function monthOf(key: DateKey): MonthKey {
  return key.slice(0, 7);
}

export function addMonths(month: MonthKey, count: number): MonthKey {
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) + count;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function weekdayOf(key: DateKey): number {
  const { year, month, day } = parts(key);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function daysInMonth(month: MonthKey): number {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

/** Rows of seven cells starting on Saturday; days outside the month are null. */
export function buildMonthGrid(month: MonthKey): Array<Array<DateKey | null>> {
  const first = `${month}-01`;
  const lead = WEEK_ORDER.indexOf(weekdayOf(first) as (typeof WEEK_ORDER)[number]);
  const cells: Array<DateKey | null> = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= daysInMonth(month); day += 1)
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7));
}

/** WAI-ARIA grid navigation: returns the date to focus after `key`, or null if the key is not a navigation key. */
export function moveFocus(date: DateKey, key: string): DateKey | null {
  const offsetInWeek = WEEK_ORDER.indexOf(weekdayOf(date) as (typeof WEEK_ORDER)[number]);
  switch (key) {
    case "ArrowLeft":
      return addDays(date, -1);
    case "ArrowRight":
      return addDays(date, 1);
    case "ArrowUp":
      return addDays(date, -7);
    case "ArrowDown":
      return addDays(date, 7);
    case "Home":
      return addDays(date, -offsetInWeek);
    case "End":
      return addDays(date, 6 - offsetInWeek);
    case "PageUp":
    case "PageDown": {
      const target = addMonths(monthOf(date), key === "PageUp" ? -1 : 1);
      return `${target}-${String(Math.min(Number(date.slice(8)), daysInMonth(target))).padStart(2, "0")}`;
    }
    default:
      return null;
  }
}

/**
 * Valid check-out dates for a stay starting on `start`: every occupied night from `start` up to the day before
 * check-out must be AVAILABLE. The check-out date's own status does not matter (turn-over days work).
 */
export function validCheckOuts(
  start: DateKey,
  days: Record<DateKey, { status: DayStatus }>,
  minUnits: number | null,
  maxUnits: number | null,
): Set<DateKey> {
  const result = new Set<DateKey>();
  const min = Math.max(minUnits ?? 1, 1);
  for (let nights = 1; nights <= 120; nights += 1) {
    if (days[addDays(start, nights - 1)]?.status !== "AVAILABLE") break;
    if (maxUnits !== null && nights > maxUnits) break;
    if (nights >= min) result.add(addDays(start, nights));
  }
  return result;
}

export function nightsBetween(start: DateKey, end: DateKey): number {
  return Math.round((instantFor(end).getTime() - instantFor(start).getTime()) / DAY_MS);
}

export type DayPart = "morning" | "afternoon" | "evening";

export function partOfDay(startMinutes: number): DayPart {
  return startMinutes < 12 * 60 ? "morning" : startMinutes < 17 * 60 ? "afternoon" : "evening";
}

export function groupSlots(slots: Slot[]): Array<{ part: DayPart; slots: Slot[] }> {
  const groups: Array<{ part: DayPart; slots: Slot[] }> = [];
  for (const part of ["morning", "afternoon", "evening"] as const) {
    const inPart = slots.filter((slot) => partOfDay(slot.startMinutes) === part);
    if (inPart.length) groups.push({ part, slots: inPart });
  }
  return groups;
}

/**
 * How many consecutive slots can be booked starting at `index` (1 for fixed-session listings). Slots must be
 * back to back and AVAILABLE; the duration must respect the listing's min/max hours.
 */
export function allowedSlotCounts(
  slots: Slot[],
  index: number,
  slotMinutes: number,
  fixedSession: boolean,
  minHours: number | null,
  maxHours: number | null,
): number[] {
  if (slots[index]?.status !== "AVAILABLE") return [];
  if (fixedSession) return [1];
  const counts: number[] = [];
  for (let count = 1; index + count - 1 < slots.length; count += 1) {
    const slot = slots[index + count - 1];
    const previous = count > 1 ? slots[index + count - 2] : undefined; // only later slots must touch the one before
    if (slot.status !== "AVAILABLE" || (previous && previous.endAt !== slot.startAt)) break;
    const hours = (count * slotMinutes) / 60;
    if (maxHours !== null && hours > maxHours) break;
    if (minHours === null || hours >= minHours) counts.push(count);
  }
  return counts;
}

function googleStamp(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

/** Link that opens Google Calendar's "add event" screen. Needs no sign-in or API access from us. */
export function googleCalendarUrl(event: {
  title: string;
  startAt: string;
  endAt: string;
  details?: string;
  location?: string;
}): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${googleStamp(new Date(event.startAt))}/${googleStamp(new Date(event.endAt))}`,
    ctz: "Asia/Dhaka",
  });
  if (event.details) query.set("details", event.details);
  if (event.location) query.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

/** Marks every date a [startAt, endAt) interval touches, so the host calendar can show counts per day. */
export function datesTouched(startAt: string, endAt: string): DateKey[] {
  const first = dateKeyOf(new Date(startAt));
  const last = dateKeyOf(new Date(new Date(endAt).getTime() - 1));
  const dates: DateKey[] = [];
  for (let date = first; date <= last && dates.length < 400; date = addDays(date, 1))
    dates.push(date);
  return dates;
}

export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** "YYYY-MM-DDTHH:mm" in Dhaka time for an instant (the format the visit form keeps in state). */
export function toDhakaInput(iso: string): string {
  const instant = new Date(iso);
  const minutes = minutesOf(instant);
  return `${dateKeyOf(instant)}T${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
