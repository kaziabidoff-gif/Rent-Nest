/**
 * All Asia/Dhaka calendar maths lives here. Bangladesh has no daylight saving, so a fixed UTC+06:00 offset is
 * exact, needs no Intl lookups and is trivially testable. Dates are `YYYY-MM-DD` strings ("date keys"), months
 * are `YYYY-MM`, and times of day are minutes after local midnight.
 */
export const DHAKA_OFFSET_MINUTES = 6 * 60;
export const MINUTES_PER_DAY = 1440;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export type DateKey = string;
export type MonthKey = string;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1970 || year > 2200 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isMonthKey(value: unknown): value is MonthKey {
  if (typeof value !== "string") return false;
  const match = MONTH_PATTERN.exec(value);
  return (
    !!match &&
    Number(match[1]) >= 1970 &&
    Number(match[1]) <= 2200 &&
    Number(match[2]) >= 1 &&
    Number(match[2]) <= 12
  );
}

function parts(key: DateKey) {
  const match = DATE_PATTERN.exec(key);
  if (!match) throw new RangeError(`Invalid date key: ${key}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** The instant at which `minutes` after local midnight on `key` occurs in Asia/Dhaka. */
export function instantFor(key: DateKey, minutes = 0): Date {
  const { year, month, day } = parts(key);
  return new Date(Date.UTC(year, month - 1, day) + (minutes - DHAKA_OFFSET_MINUTES) * MINUTE_MS);
}

function shifted(instant: Date) {
  return new Date(instant.getTime() + DHAKA_OFFSET_MINUTES * MINUTE_MS);
}

/** The Asia/Dhaka calendar date of an instant. */
export function dateKeyOf(instant: Date): DateKey {
  return shifted(instant).toISOString().slice(0, 10);
}

/** Minutes after local midnight (0-1439) of an instant in Asia/Dhaka. */
export function minutesOf(instant: Date): number {
  const local = shifted(instant);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

/** 0 = Sunday … 6 = Saturday, the convention used by `availability_rules.day_of_week`. */
export function weekdayOf(key: DateKey): number {
  const { year, month, day } = parts(key);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDays(key: DateKey, days: number): DateKey {
  const { year, month, day } = parts(key);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function dayDifference(from: DateKey, to: DateKey): number {
  const a = parts(from);
  const b = parts(to);
  return (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS;
}

export function monthKeyOf(key: DateKey): MonthKey {
  return key.slice(0, 7);
}

export function addMonths(month: MonthKey, count: number): MonthKey {
  const match = MONTH_PATTERN.exec(month);
  if (!match) throw new RangeError(`Invalid month key: ${month}`);
  const index = Number(match[1]) * 12 + (Number(match[2]) - 1) + count;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Every date of the month, in order. */
export function datesOfMonth(month: MonthKey): DateKey[] {
  const match = MONTH_PATTERN.exec(month);
  if (!match) throw new RangeError(`Invalid month key: ${month}`);
  const length = new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
  return Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
}

export function formatMinutes(minutes: number): string {
  const safe = Math.min(Math.max(Math.round(minutes), 0), MINUTES_PER_DAY);
  return `${String(Math.floor(safe / 60) % 24).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}
