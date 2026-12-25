// Feature 4: Notifications, Calendar & Reminders (Maisha)
import { addDays, dateKeyOf, minutesOf, type DateKey } from "../availability/calendar-math";
import type { ScheduleItem } from "./feature4-notifications-types";

const HOUR_MS = 3_600_000;

/** Form values are always Bangladesh time (UTC+6, no daylight saving), whatever the browser's time zone is. */
export const toDhakaIso = (date: DateKey, time: string) => `${date}T${time}:00+06:00`;

export function toFormValues(instant: Date): { date: DateKey; time: string } {
  const minutes = minutesOf(instant);
  return {
    date: dateKeyOf(instant),
    time: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
  };
}

/**
 * When to remind someone about a schedule item: a day before, or an hour before when it is sooner than that.
 * Rent is due on a whole day, so its reminder is at 9 am the day before. Null means the user should choose.
 */
export function suggestReminderTime(
  item: Pick<ScheduleItem, "at" | "allDay">,
  now = new Date(),
): { date: DateKey; time: string } | null {
  const at = new Date(item.at);
  const options = item.allDay
    ? [
        new Date(toDhakaIso(addDays(dateKeyOf(at), -1), "09:00")),
        new Date(toDhakaIso(dateKeyOf(at), "09:00")),
      ]
    : [new Date(at.getTime() - 24 * HOUR_MS), new Date(at.getTime() - HOUR_MS)];
  const best = options.find((option) => option > now);
  return best ? toFormValues(best) : null;
}
