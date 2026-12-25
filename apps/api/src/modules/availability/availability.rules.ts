import { MINUTES_PER_DAY, type DateKey, weekdayOf } from "./availability.dhaka-time";

/** A weekly-hours row as stored in `availability_rules` (Prisma returns TIME columns as 1970-01-01 dates). */
export type RuleRow = { dayOfWeek: number; startTime: Date; endTime: Date; isAvailable?: boolean };
export type Window = { start: number; end: number };
export type WeeklyWindows = Window[][];

/** `TIME` cannot hold 24:00, so 23:59 is stored and read back as "until midnight". */
const END_OF_DAY_STORED = 23 * 60 + 59;

export function timeToMinutes(value: Date): number {
  return value.getUTCHours() * 60 + value.getUTCMinutes();
}

export function endTimeToMinutes(value: Date): number {
  const minutes = timeToMinutes(value);
  return minutes === END_OF_DAY_STORED ? MINUTES_PER_DAY : minutes;
}

/** The value to persist for a window end (1440 → 23:59). */
export function minutesToStoredTime(minutes: number): Date {
  const clamped = minutes >= MINUTES_PER_DAY ? END_OF_DAY_STORED : Math.max(minutes, 0);
  return new Date(Date.UTC(1970, 0, 1, 0, clamped));
}

function mergeWindows(windows: Window[]): Window[] {
  const sorted = [...windows].sort((a, b) => a.start - b.start);
  const merged: Window[] = [];
  for (const window of sorted) {
    const last = merged[merged.length - 1];
    if (last && window.start <= last.end) last.end = Math.max(last.end, window.end);
    else merged.push({ ...window });
  }
  return merged;
}

/** Groups rows by weekday into sorted, merged windows. Rows flagged `isAvailable: false` are ignored. */
export function weeklyWindows(rows: RuleRow[]): WeeklyWindows {
  const byDay: Window[][] = Array.from({ length: 7 }, () => []);
  for (const row of rows) {
    if (row.isAvailable === false || row.dayOfWeek < 0 || row.dayOfWeek > 6) continue;
    const start = timeToMinutes(row.startTime);
    const end = endTimeToMinutes(row.endTime);
    if (end > start) byDay[row.dayOfWeek].push({ start, end });
  }
  return byDay.map(mergeWindows);
}

export function windowsFor(key: DateKey, weekly: WeeklyWindows): Window[] {
  return weekly[weekdayOf(key)] ?? [];
}

export function hasAnyHours(weekly: WeeklyWindows): boolean {
  return weekly.some((windows) => windows.length > 0);
}

/** True when [startMinutes, endMinutes) lies inside one window. */
export function fitsInWindow(startMinutes: number, endMinutes: number, windows: Window[]): boolean {
  return windows.some((window) => startMinutes >= window.start && endMinutes <= window.end);
}
