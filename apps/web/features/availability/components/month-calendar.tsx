"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatNumber, localeFor } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import {
  addMonths,
  buildMonthGrid,
  moveFocus,
  monthOf,
  todayKey,
  WEEK_ORDER,
  type DateKey,
  type DayStatus,
  type MonthKey,
} from "../calendar-math";

export type CalendarCell = { status: DayStatus; openSlots?: number };

type Props = {
  month: MonthKey;
  onMonthChange: (month: MonthKey) => void;
  days: Record<DateKey, CalendarCell>;
  /** "range" highlights the dates between `start` and `end`. */
  mode: "single" | "range";
  start?: DateKey | null;
  end?: DateKey | null;
  isSelectable: (date: DateKey) => boolean;
  /** Why a date cannot be chosen; announced and shown when the user tries. */
  explain: (date: DateKey) => string;
  onSelect: (date: DateKey) => void;
  minMonth: MonthKey;
  maxMonth: MonthKey;
  loading?: boolean;
  /** Small text under the day number (host view: counts). */
  badges?: Record<DateKey, string>;
  legend?: DayStatus[];
  helpText?: string;
};

const dateOf = (key: DateKey) => new Date(`${key}T00:00:00Z`);

/**
 * Accessible month calendar following the WAI-ARIA grid / date-picker pattern: one tab stop with roving focus,
 * arrow keys move by day and week, Home/End by week edge, Page Up/Down by month, Enter/Space chooses. Unavailable
 * days stay visible and focusable; choosing one explains why instead of doing nothing.
 */
export function MonthCalendar({
  month,
  onMonthChange,
  days,
  mode,
  start = null,
  end = null,
  isSelectable,
  explain,
  onSelect,
  minMonth,
  maxMonth,
  loading = false,
  badges,
  legend,
  helpText,
}: Props) {
  const { t, lang } = useT();
  const uid = useId();
  const locale = localeFor(lang);
  const today = todayKey();
  const [focused, setFocused] = useState<DateKey | null>(null);
  const [notice, setNotice] = useState("");
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingFocus = useRef<DateKey | null>(null);

  const defaultFocus = (
    start && monthOf(start) === month ? start : monthOf(today) === month ? today : `${month}-01`
  ) as DateKey;
  const focusDate = focused && monthOf(focused) === month ? focused : defaultFocus;
  const grid = buildMonthGrid(month);
  const monthTitle = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateOf(`${month}-01`));
  const fullDate = (key: DateKey) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(dateOf(key));
  const weekdayName = (weekday: number, style: "long" | "short") =>
    new Intl.DateTimeFormat(locale, { weekday: style, timeZone: "UTC" }).format(
      new Date(Date.UTC(2023, 0, 1 + weekday)),
    );

  useEffect(() => {
    if (pendingFocus.current) {
      buttons.current[pendingFocus.current]?.focus();
      pendingFocus.current = null;
    }
  });

  function move(next: DateKey) {
    pendingFocus.current = next;
    setFocused(next);
    if (monthOf(next) !== month) onMonthChange(monthOf(next));
  }

  function choose(date: DateKey) {
    if (isSelectable(date)) {
      setNotice("");
      onSelect(date);
    } else setNotice(explain(date));
  }

  function onKeyDown(event: React.KeyboardEvent, date: DateKey) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(date);
      return;
    }
    const next = moveFocus(date, event.key);
    if (!next) return;
    event.preventDefault();
    const nextMonth = monthOf(next);
    if (nextMonth < minMonth || nextMonth > maxMonth) return;
    move(next);
  }

  const inRange = (date: DateKey) =>
    mode === "range" && !!start && !!end && date > start && date < end;
  const labelFor = (date: DateKey, cell: CalendarCell | undefined) => {
    const status = cell?.status ?? "CLOSED";
    const parts = [fullDate(date)];
    if (date === today) parts.push(t("avail.today"));
    if (date === start || date === end) parts.push(t("avail.selected"));
    parts.push(t(`avail.status.${status}` as never));
    if (status === "LIMITED" && cell?.openSlots)
      parts.push(t("avail.timesLeft", { n: formatNumber(lang, cell.openSlots) }));
    return parts.join(", ");
  };

  return (
    <div className={`cal${loading ? " is-loading" : ""}`} aria-busy={loading}>
      <div className="cal-head">
        <button
          type="button"
          className="cal-nav"
          aria-label={t("avail.prevMonth")}
          disabled={month <= minMonth}
          onClick={() => onMonthChange(addMonths(month, -1))}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <h3 id={`${uid}-title`} className="cal-title" aria-live="polite">
          {monthTitle}
        </h3>
        <button
          type="button"
          className="cal-nav"
          aria-label={t("avail.nextMonth")}
          disabled={month >= maxMonth}
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <table
        className="cal-grid"
        role="grid"
        aria-labelledby={`${uid}-title`}
        aria-describedby={`${uid}-help`}
      >
        <thead>
          <tr>
            {WEEK_ORDER.map((weekday) => (
              <th key={weekday} scope="col" abbr={weekdayName(weekday, "long")}>
                {weekdayName(weekday, "short")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((date, columnIndex) => {
                if (!date)
                  return (
                    <td key={`blank-${columnIndex}`} className="cal-blank" aria-hidden="true" />
                  );
                const cell = days[date];
                const status = cell?.status ?? (loading ? "PAST" : "CLOSED");
                const selected = date === start || date === end;
                const selectable = isSelectable(date);
                return (
                  <td key={date} aria-selected={selected} role="gridcell">
                    <button
                      type="button"
                      ref={(element) => {
                        buttons.current[date] = element;
                      }}
                      tabIndex={date === focusDate ? 0 : -1}
                      aria-disabled={!selectable}
                      aria-current={date === today ? "date" : undefined}
                      aria-label={labelFor(date, cell)}
                      className={`cal-day status-${status}${selected ? " is-selected" : ""}${inRange(date) ? " in-range" : ""}${date === today ? " is-today" : ""}${selectable ? "" : " is-unselectable"}`}
                      onClick={() => choose(date)}
                      onKeyDown={(event) => onKeyDown(event, date)}
                      onFocus={() => setFocused(date)}
                    >
                      <span className="cal-num">{formatNumber(lang, Number(date.slice(8)))}</span>
                      {badges?.[date] ? (
                        <span className="cal-badge" aria-hidden="true">
                          {badges[date]}
                        </span>
                      ) : (
                        <span className="cal-mark" aria-hidden="true" />
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p id={`${uid}-help`} className="cal-help">
        {helpText ?? t("avail.gridHelp")}
      </p>
      <p className="cal-notice" role="status">
        {notice}
      </p>
      {legend && (
        <ul className="cal-legend" aria-label={t("avail.legend")}>
          {legend.map((status) => (
            <li key={status}>
              <span className={`cal-swatch status-${status}`} aria-hidden="true" />
              {t(`avail.status.${status}` as never)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
