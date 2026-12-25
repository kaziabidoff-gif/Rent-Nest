import type { AgendaEvent } from "./availability.api";
import { datesTouched, instantFor, type DateKey, type MonthKey } from "./calendar-math";
import type { CalendarCell } from "./components/month-calendar";

const DAY_MS = 86_400_000;

function coversWholeDay(event: AgendaEvent, date: DateKey) {
  const dayStart = instantFor(date).getTime();
  return (
    new Date(event.startAt).getTime() <= dayStart &&
    new Date(event.endAt).getTime() >= dayStart + DAY_MS
  );
}

function statusOf(date: DateKey, events: AgendaEvent[], today: DateKey): CalendarCell["status"] {
  if (date < today) return "PAST";
  if (events.some((event) => event.kind === "BLOCK" && coversWholeDay(event, date)))
    return "BLOCKED";
  return events.some((event) => event.kind !== "BLOCK") ? "BOOKED" : "AVAILABLE";
}

/** The month's events grouped by day, with the colour each day gets on the calendar. */
export function buildAgendaDays(events: AgendaEvent[], month: MonthKey, today: DateKey) {
  const byDate: Record<DateKey, AgendaEvent[]> = {};
  for (const event of events)
    for (const date of datesTouched(event.startAt, event.endAt)) (byDate[date] ??= []).push(event);

  const days: Record<DateKey, CalendarCell> = {};
  for (let day = 1; day <= 31; day += 1) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    days[date] = { status: statusOf(date, byDate[date] ?? [], today) };
  }
  return { days, byDate };
}
