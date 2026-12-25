import type { WeeklyDto } from "./availability.api";
import { parseClock } from "./calendar-math";

export type EditableWindow = { start: string; end: string };
export type EditableDay = { open: boolean; windows: EditableWindow[] };
/** Index = day of week (0 = Sunday … 6 = Saturday), the same as the API. */
export type HoursModel = EditableDay[];
export const MAX_WINDOWS = 4;
export const DEFAULT_WINDOW: EditableWindow = { start: "09:00", end: "21:00" };

const closedDay = (): EditableDay => ({ open: false, windows: [] });

/** The API reports "until midnight" as 24:00; a time input can only hold 23:59, which the API treats the same way. */
export function fromDto(weekly: WeeklyDto[]): HoursModel {
  const model: HoursModel = Array.from({ length: 7 }, closedDay);
  for (const day of weekly) {
    if (day.dayOfWeek < 0 || day.dayOfWeek > 6) continue;
    const windows = day.windows.map((window) => ({
      start: window.start,
      end: window.end === "24:00" ? "23:59" : window.end,
    }));
    model[day.dayOfWeek] = { open: windows.length > 0, windows };
  }
  return model;
}

export function toDto(model: HoursModel): WeeklyDto[] {
  return model.map((day, dayOfWeek) => ({
    dayOfWeek,
    windows: day.open ? day.windows.map((window) => ({ ...window })) : [],
  }));
}

export type WindowIssue = "format" | "end" | "overlap";

/** Problems of one day, by window index. Overlap is reported on the later window. */
export function dayIssues(day: EditableDay): Record<number, WindowIssue> {
  const issues: Record<number, WindowIssue> = {};
  if (!day.open) return issues;
  const parsed = day.windows.map((window) => ({
    start: parseClock(window.start),
    end: parseClock(window.end),
  }));
  parsed.forEach((window, index) => {
    if (window.start === null || window.end === null) issues[index] = "format";
    else if (window.end <= window.start) issues[index] = "end";
  });
  const order = parsed
    .map((window, index) => ({ ...window, index }))
    .filter((window) => window.start !== null && window.end !== null && !(window.index in issues))
    .sort((a, b) => (a.start as number) - (b.start as number));
  for (let i = 1; i < order.length; i += 1)
    if ((order[i].start as number) < (order[i - 1].end as number))
      issues[order[i].index] = "overlap";
  return issues;
}

export function hasIssues(model: HoursModel): boolean {
  return model.some((day) => Object.keys(dayIssues(day)).length > 0);
}

export function sameModel(a: HoursModel, b: HoursModel): boolean {
  return JSON.stringify(toDto(a)) === JSON.stringify(toDto(b));
}

export function openDay(day: EditableDay): EditableDay {
  return { open: true, windows: day.windows.length ? day.windows : [{ ...DEFAULT_WINDOW }] };
}

export const presets = {
  daily: (): HoursModel =>
    Array.from({ length: 7 }, () => ({ open: true, windows: [{ ...DEFAULT_WINDOW }] })),
  /** Sunday–Thursday, 9 am – 6 pm: Bangladesh's working week. */
  weekdays: (): HoursModel =>
    Array.from({ length: 7 }, (_, day) =>
      day >= 0 && day <= 4
        ? { open: true, windows: [{ start: "09:00", end: "18:00" }] }
        : closedDay(),
    ),
  clear: (): HoursModel => Array.from({ length: 7 }, closedDay),
  /** Copies the first open day (in week order Sat → Fri) to every day; unchanged if no day is open. */
  copyFirst: (model: HoursModel, order: readonly number[]): HoursModel => {
    const source = order.map((day) => model[day]).find((day) => day.open && day.windows.length);
    return source
      ? Array.from({ length: 7 }, () => ({
          open: true,
          windows: source.windows.map((window) => ({ ...window })),
        }))
      : model;
  },
};
