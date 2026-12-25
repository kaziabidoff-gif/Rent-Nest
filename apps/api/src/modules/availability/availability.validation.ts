import { MAX_BLOCK_DAYS, MAX_WINDOWS_PER_DAY } from "./availability.engine-config";
import { MINUTES_PER_DAY } from "./availability.dhaka-time";
import type { Window } from "./availability.rules";

export type FieldIssue = { field: string; message: string };
export type WeeklyDay = { dayOfWeek: number; windows: Window[] };

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** "HH:mm" → minutes. "24:00" and "23:59" both mean midnight at the end of the day (1440). */
export function parseClock(value: unknown, allowEndOfDay: boolean): number | null {
  if (typeof value !== "string") return null;
  if (allowEndOfDay && (value === "24:00" || value === "23:59")) return MINUTES_PER_DAY;
  const match = TIME_PATTERN.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** The opening ranges of one day, sorted. Problems are added to `errors`. */
function parseWindows(raw: unknown[], field: string, errors: FieldIssue[]): Window[] {
  const windows: Window[] = [];
  raw.forEach((entry, index) => {
    const windowField = `${field}.windows[${index}]`;
    const start = isRecord(entry) ? parseClock(entry.start, false) : null;
    const end = isRecord(entry) ? parseClock(entry.end, true) : null;
    if (start === null || end === null)
      errors.push({ field: windowField, message: "Use times in HH:mm format." });
    else if (end <= start)
      errors.push({
        field: windowField,
        message: "The closing time must be after the opening time.",
      });
    else windows.push({ start, end });
  });
  const sorted = [...windows].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i += 1)
    if (sorted[i].start < sorted[i - 1].end)
      errors.push({
        field: `${field}.windows`,
        message: "Time ranges on one day must not overlap.",
      });
  return sorted;
}

function isDayOfWeek(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6;
}

/** One `{ dayOfWeek, windows }` entry, or null when it cannot be read at all. */
function parseDay(
  entry: unknown,
  field: string,
  seen: Set<number>,
  errors: FieldIssue[],
): WeeklyDay | null {
  if (!isRecord(entry) || !isDayOfWeek(entry.dayOfWeek)) {
    errors.push({
      field,
      message: "dayOfWeek must be a whole number from 0 (Sunday) to 6 (Saturday).",
    });
    return null;
  }
  const dayOfWeek = entry.dayOfWeek;
  if (seen.has(dayOfWeek)) errors.push({ field, message: "Each day can appear only once." });
  seen.add(dayOfWeek);

  if (!Array.isArray(entry.windows)) {
    errors.push({ field: `${field}.windows`, message: "windows must be an array." });
    return null;
  }
  if (entry.windows.length > MAX_WINDOWS_PER_DAY) {
    errors.push({
      field: `${field}.windows`,
      message: `Use at most ${MAX_WINDOWS_PER_DAY} time ranges per day.`,
    });
    return null;
  }
  return { dayOfWeek, windows: parseWindows(entry.windows, field, errors) };
}

/**
 * Validates `{ days: [{ dayOfWeek, windows: [{ start, end }] }] }`. Days that are missing or have no windows are
 * closed. Windows may touch but not overlap, and each day holds at most MAX_WINDOWS_PER_DAY.
 */
export function parseWeeklyHours(body: unknown): { data?: WeeklyDay[]; errors: FieldIssue[] } {
  const errors: FieldIssue[] = [];
  const days = isRecord(body) && Array.isArray(body.days) ? body.days : null;
  if (!days) return { errors: [{ field: "days", message: "days must be an array." }] };
  if (days.length > 7) errors.push({ field: "days", message: "At most seven days can be set." });

  const seen = new Set<number>();
  const result: WeeklyDay[] = [];
  days.slice(0, 7).forEach((entry, index) => {
    const day = parseDay(entry, `days[${index}]`, seen, errors);
    if (day) result.push(day);
  });
  return errors.length ? { errors } : { data: result, errors };
}

export type BlockInput = { startAt: Date; endAt: Date; reason: string | null };

export function parseBlockedPeriod(
  body: unknown,
  now = new Date(),
): { data?: BlockInput; errors: FieldIssue[] } {
  const errors: FieldIssue[] = [];
  const input = isRecord(body) ? body : {};
  const toDate = (value: unknown) =>
    typeof value === "string" && value.length < 40 && !Number.isNaN(Date.parse(value))
      ? new Date(value)
      : null;
  const startAt = toDate(input.startAt);
  const endAt = toDate(input.endAt);
  if (!startAt) errors.push({ field: "startAt", message: "startAt must be an ISO date-time." });
  if (!endAt) errors.push({ field: "endAt", message: "endAt must be an ISO date-time." });
  let reason: string | null = null;
  if (input.reason !== undefined && input.reason !== null && input.reason !== "") {
    if (typeof input.reason !== "string")
      errors.push({ field: "reason", message: "reason must be text." });
    else if (input.reason.trim().length > 255)
      errors.push({ field: "reason", message: "reason must be 255 characters or fewer." });
    else reason = input.reason.trim().replace(/\s+/g, " ");
  }
  if (startAt && endAt) {
    if (endAt <= startAt)
      errors.push({ field: "endAt", message: "The end must be after the start." });
    else if (endAt <= now)
      errors.push({ field: "endAt", message: "Block a period that has not already ended." });
    else if ((endAt.getTime() - startAt.getTime()) / 86_400_000 > MAX_BLOCK_DAYS)
      errors.push({ field: "endAt", message: `A block can cover at most ${MAX_BLOCK_DAYS} days.` });
  }
  return errors.length || !startAt || !endAt
    ? { errors }
    : { data: { startAt, endAt, reason }, errors };
}
