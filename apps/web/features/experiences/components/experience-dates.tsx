"use client";

import { useState } from "react";
import { localeFor } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import { addDays, monthOf, todayKey, type DateKey, type DayStatus, type MonthKey } from "../../availability/calendar-math";
import { MonthCalendar } from "../../availability/components/month-calendar";
import { formatTime } from "../../availability/components/slot-picker";
import { useDaySlots } from "../../availability/use-day-slots";
import { useListingCalendar } from "../../availability/use-listing-calendar";

const LEGEND: DayStatus[] = ["AVAILABLE", "CLOSED"];

/** The dates and start times of an experience. Booking a seat arrives with shared sessions (prototype step 3). */
export function ExperienceDates({ listingId }: { listingId: string }) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [day, setDay] = useState<DateKey | null>(null);
  const calendar = useListingCalendar(listingId, month);
  const slots = useDaySlots(listingId, day);
  const { meta } = calendar;

  if (!meta) {
    return calendar.status === "error"
      ? <div className="avail-panel avail-note" role="alert"><p>{t("avail.loadError")}</p><button type="button" className="button secondary" onClick={calendar.reload}>{t("state.retry")}</button></div>
      : <div className="avail-panel" role="status" aria-label={t("avail.loading")}><span className="skeleton" style={{ height: 260 }} aria-hidden="true" /></div>;
  }
  if (!meta.openForBooking) return <div className="avail-panel avail-note" role="status"><p>{t(`avail.notOpen.${meta.closedReason ?? "NO_HOURS"}` as never)}</p></div>;

  const open = (date: DateKey) => ["AVAILABLE", "LIMITED"].includes(calendar.days[date]?.status ?? "");
  return (
    <section className="avail-panel" aria-labelledby={`dates-${listingId}`}>
      <h3 id={`dates-${listingId}`} className="avail-step">{t("exp.dates")}</h3>
      <MonthCalendar
        month={month} onMonthChange={setMonth} days={calendar.days} mode="single" start={day} end={null}
        isSelectable={open} explain={(date) => t(`avail.reason.${calendar.days[date]?.status ?? "CLOSED"}` as never, { days: meta.maxAdvanceDays })} onSelect={setDay}
        minMonth={monthOf(todayKey())} maxMonth={monthOf(addDays(todayKey(), meta.maxAdvanceDays))} loading={calendar.status === "loading"} legend={LEGEND}
      />
      {day && slots.status === "loading" && <p className="avail-note" role="status">{t("avail.loading")}</p>}
      {day && slots.status === "error" && <p className="avail-note" role="alert">{t("avail.loadError")} <button type="button" className="link-button" onClick={slots.reload}>{t("state.retry")}</button></p>}
      {day && slots.data && (
        <ul className="experience-slots" aria-label={t("exp.times")}>
          {slots.data.slots.map((slot) => <li key={slot.startAt} className={slot.status === "AVAILABLE" ? "" : "is-closed"}>{t("avail.timeRange", { start: formatTime(slot.startAt, locale), end: formatTime(slot.endAt, locale) })}</li>)}
        </ul>
      )}
      <p className="avail-note">{t("exp.bookingSoon")}</p>
    </section>
  );
}
