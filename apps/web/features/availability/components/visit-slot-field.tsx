"use client";

import { useState } from "react";
import { localeFor } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import {
  addDays,
  instantFor,
  monthOf,
  todayKey,
  toDhakaInput,
  type DateKey,
  type DayStatus,
  type MonthKey,
} from "../calendar-math";
import { useDaySlots } from "../use-day-slots";
import { useListingCalendar } from "../use-listing-calendar";
import { MonthCalendar } from "./month-calendar";
import { SlotPicker } from "./slot-picker";

const LEGEND: DayStatus[] = ["AVAILABLE", "LIMITED", "FULL", "BLOCKED", "CLOSED"];

/**
 * One-hour visit picker for long-term listings: pick a day, then a start time. `value` and `onChange` use the
 * Dhaka "YYYY-MM-DDTHH:mm" string the visit form already works with.
 */
export function VisitSlotField({
  listingId,
  value,
  onChange,
}: {
  listingId: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [day, setDay] = useState<DateKey | null>(null);
  const calendar = useListingCalendar(listingId, month);
  const slots = useDaySlots(listingId, day);
  const chosen = value
    ? instantFor(
        value.slice(0, 10),
        Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16)),
      ).toISOString()
    : null;
  const maxMonth = monthOf(addDays(todayKey(), calendar.meta?.maxAdvanceDays ?? 365));

  if (calendar.status === "error" && !calendar.meta)
    return (
      <div className="avail-note" role="alert">
        <p>{t("avail.loadError")}</p>
        <button type="button" className="button secondary" onClick={calendar.reload}>
          {t("state.retry")}
        </button>
      </div>
    );
  if (calendar.meta && !calendar.meta.openForBooking)
    return (
      <p className="avail-note" role="status">
        {t(`avail.notOpen.${calendar.meta.closedReason ?? "NO_HOURS"}` as never)}
      </p>
    );

  const selectable = (date: DateKey) =>
    ["AVAILABLE", "LIMITED"].includes(calendar.days[date]?.status ?? "");
  return (
    <div className="visit-picker">
      <p className="avail-step">{day ? t("avail.visit.pickTime") : t("avail.visit.pickDay")}</p>
      <MonthCalendar
        month={month}
        onMonthChange={setMonth}
        days={calendar.days}
        mode="single"
        start={day}
        isSelectable={selectable}
        explain={(date) =>
          t(`avail.reason.${calendar.days[date]?.status ?? "CLOSED"}` as never, {
            days: calendar.meta?.maxAdvanceDays ?? 365,
          })
        }
        onSelect={(date) => {
          setDay(date);
          onChange("");
        }}
        minMonth={monthOf(todayKey())}
        maxMonth={maxMonth}
        loading={calendar.status === "loading"}
        legend={LEGEND}
      />
      {day && (
        <SlotPicker
          slots={slots.data?.slots ?? []}
          selected={chosen}
          onSelect={(startAt) => onChange(toDhakaInput(startAt))}
          status={slots.status === "idle" ? "loading" : slots.status}
          onRetry={slots.reload}
          showRange
          legend={new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
            new Date(`${day}T00:00:00Z`),
          )}
        />
      )}
    </div>
  );
}
