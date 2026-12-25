/**
 * Compatibility layer. The Asia/Dhaka maths and weekly-window logic live in `dhaka-time.ts` and `rules.ts`;
 * these names are kept so the booking and visit services keep working unchanged.
 */
import { dateKeyOf, dayDifference, minutesOf } from "./availability.dhaka-time";
import { fitsInWindow, weeklyWindows, windowsFor, type RuleRow } from "./availability.rules";

export function localDateKey(date: Date) {
  return dateKeyOf(date);
}

export function localDateDifference(startAt: Date, endAt: Date) {
  return dayDifference(dateKeyOf(startAt), dateKeyOf(endAt));
}

export function localMinutesAfterMidnight(date: Date) {
  return minutesOf(date);
}

/** True when every part of [startAt, endAt), split at Dhaka midnights, lies inside an opening window. */
export function isWithinAvailabilityRules(startAt: Date, endAt: Date, rules: RuleRow[]) {
  const weekly = weeklyWindows(rules);
  let cursor = startAt;
  while (cursor < endAt) {
    const key = dateKeyOf(cursor);
    const nextMidnight = new Date(
      Date.parse(`${key}T00:00:00.000Z`) - 6 * 60 * 60 * 1000 + 86_400_000,
    );
    const segmentEnd = endAt < nextMidnight ? endAt : nextMidnight;
    const from = minutesOf(cursor);
    const to = segmentEnd.getTime() === nextMidnight.getTime() ? 1440 : minutesOf(segmentEnd);
    if (!fitsInWindow(from, to, windowsFor(key, weekly))) return false;
    cursor = segmentEnd;
  }
  return true;
}
