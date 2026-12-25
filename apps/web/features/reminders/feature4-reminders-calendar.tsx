// Feature 4: Notifications, Calendar & Reminders (Maisha)
"use client";

import {
  addMonths,
  buildMonthGrid,
  monthOf,
  todayKey,
  WEEK_ORDER,
  type DateKey,
  type MonthKey,
} from "../availability/calendar-math";
import { formatNumber, localeFor } from "../../shared/i18n";
import { useT } from "../../shared/i18n/provider";
import { FEATURE4_STRINGS, fill } from "./feature4-notifications-strings";

type Props = {
  month: MonthKey;
  onMonthChange: (month: MonthKey) => void;
  counts: Record<DateKey, number>;
  selected: DateKey | null;
  onSelect: (date: DateKey | null) => void;
};

/** Month view of everything scheduled. Choosing the selected day again clears the filter. */
export function Feature4RemindersCalendar({
  month,
  onMonthChange,
  counts,
  selected,
  onSelect,
}: Props) {
  const { lang } = useT();
  const s = FEATURE4_STRINGS[lang];
  const today = todayKey();
  const format = (key: DateKey, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(localeFor(lang), { ...options, timeZone: "UTC" }).format(
      new Date(`${key}T00:00:00Z`),
    );
  const label = (date: DateKey) =>
    [
      format(date, { dateStyle: "full" }),
      ...(date === today ? [s.today] : []),
      ...(counts[date] ? [fill(s.itemCount, { n: formatNumber(lang, counts[date]) })] : []),
    ].join(", ");
  // 2023-01-01 was a Sunday, so weekday n is the (n + 1)th.
  const weekday = (day: number, width: "short" | "long") =>
    format(`2023-01-0${day + 1}`, { weekday: width });

  return (
    <section className="f4-card f4-calendar" aria-label={s.calendar}>
      <div className="f4-calendar-head">
        <button
          type="button"
          aria-label={s.prevMonth}
          disabled={month <= addMonths(monthOf(today), -1)}
          onClick={() => onMonthChange(addMonths(month, -1))}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <h3 aria-live="polite">{format(`${month}-01`, { month: "long", year: "numeric" })}</h3>
        <button
          type="button"
          aria-label={s.nextMonth}
          disabled={month >= addMonths(monthOf(today), 12)}
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <table>
        <thead>
          <tr>
            {WEEK_ORDER.map((day) => (
              <th key={day} scope="col" abbr={weekday(day, "long")}>
                {weekday(day, "short")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buildMonthGrid(month).map((week, row) => (
            <tr key={row}>
              {week.map((date, column) => (
                <td key={date ?? `blank-${column}`}>
                  {date && (
                    <button
                      type="button"
                      className={`${date === today ? "is-today" : ""}${counts[date] ? " has-items" : ""}`}
                      aria-label={label(date)}
                      aria-pressed={date === selected}
                      onClick={() => onSelect(date === selected ? null : date)}
                    >
                      {formatNumber(lang, Number(date.slice(8)))}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="f4-muted">{s.calendarHelp}</p>
    </section>
  );
}
