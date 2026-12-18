"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { API_BASE_URL } from "../../../shared/api/client";
import { ensureApiUser } from "../../../shared/api/auth-api";
import { formatNumber, localeFor } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import { availabilityApi, type PriceCheck } from "../api";
import { addDays, allowedSlotCounts, instantFor, monthOf, nightsBetween, parseClock, todayKey, validCheckOuts, type DateKey, type DayStatus, type MonthKey } from "../calendar-math";
import { useDaySlots } from "../use-day-slots";
import { useListingCalendar } from "../use-listing-calendar";
import { MonthCalendar } from "./month-calendar";
import { SlotPicker, formatTime } from "./slot-picker";

type Listing = { id: string; price: string; durationUnit: "HOUR" | "DAY" | "NIGHT"; capacity: number | null };
type Sent = { reference: string; total: string };

const SLOT_LEGEND: DayStatus[] = ["AVAILABLE", "LIMITED", "FULL", "BLOCKED", "CLOSED"];
const STAY_LEGEND: DayStatus[] = ["AVAILABLE", "BOOKED", "BLOCKED", "CLOSED"];

/** Replaces the old free-form date inputs: pick from a calendar that only offers what the server will accept. */
export function BookingPanel({ listing }: { listing: Listing }) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const calendar = useListingCalendar(listing.id, month);
  const { meta } = calendar;

  const [start, setStart] = useState<DateKey | null>(null);
  const [end, setEnd] = useState<DateKey | null>(null);
  const [day, setDay] = useState<DateKey | null>(null);
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [slotCount, setSlotCount] = useState(1);
  const [guests, setGuests] = useState(1);
  const [priceState, setPriceState] = useState<{ key: string; value: PriceCheck } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);

  const slots = useDaySlots(listing.id, meta?.mode === "SLOTS" ? day : null);
  const slotList = useMemo(() => slots.data?.slots ?? [], [slots.data]);
  const slotIndex = slotStart ? slotList.findIndex((slot) => slot.startAt === slotStart) : -1;
  const counts = meta && slotIndex >= 0 ? allowedSlotCounts(slotList, slotIndex, meta.slotMinutes ?? 60, !!meta.fixedSession, meta.minUnits, meta.maxUnits) : [];
  const activeCount = counts.includes(slotCount) ? slotCount : (counts[0] ?? 1);

  const minMonth = monthOf(todayKey());
  const maxMonth = monthOf(addDays(todayKey(), meta?.maxAdvanceDays ?? 365));
  const stays = meta?.mode === "STAYS";
  const validEnds = useMemo(() => (stays && start && !end ? validCheckOuts(start, calendar.days, meta?.minUnits ?? null, meta?.maxUnits ?? null) : new Set<DateKey>()), [stays, start, end, calendar.days, meta]);

  const period = useMemo(() => {
    if (!meta) return null;
    if (stays) {
      const inMinutes = parseClock(meta.checkInTime ?? ""); const outMinutes = parseClock(meta.checkOutTime ?? "");
      if (!start || !end || inMinutes === null || outMinutes === null) return null;
      return { startAt: instantFor(start, inMinutes).toISOString(), endAt: instantFor(end, outMinutes).toISOString() };
    }
    if (slotIndex < 0 || !counts.length) return null;
    return { startAt: slotList[slotIndex].startAt, endAt: slotList[slotIndex + activeCount - 1].endAt };
  }, [meta, stays, start, end, slotIndex, counts.length, slotList, activeCount]);

  // The price answers one specific period; "checking" is simply "no answer for the current period yet".
  const periodKey = period ? `${period.startAt}|${period.endAt}` : null;
  useEffect(() => {
    if (!period || !periodKey) return;
    const controller = new AbortController();
    availabilityApi.price(listing.id, period.startAt, period.endAt, controller.signal)
      .then((value) => setPriceState({ key: periodKey, value }))
      .catch((cause: unknown) => { if (!controller.signal.aborted) setPriceState({ key: periodKey, value: { available: false, reason: cause instanceof Error ? cause.message : t("avail.unavailable") } }); });
    return () => controller.abort();
  }, [listing.id, period, periodKey, t]);
  const price = priceState && priceState.key === periodKey ? priceState.value : null;
  const checking = !!periodKey && !price;

  const isSelectable = (date: DateKey) => {
    const status = calendar.days[date]?.status;
    if (stays) {
      if (start && !end) return date <= start ? status === "AVAILABLE" : validEnds.has(date);
      return status === "AVAILABLE";
    }
    return status === "AVAILABLE" || status === "LIMITED";
  };
  const explain = (date: DateKey) => {
    const status = calendar.days[date]?.status ?? "CLOSED";
    if (stays && start && !end && date > start) return t("avail.reason.checkout");
    return t(`avail.reason.${status}` as never, { days: meta?.maxAdvanceDays ?? 365 });
  };

  function selectDate(date: DateKey) {
    setSent(null); setError("");
    if (!stays) { setDay(date); setSlotStart(null); setSlotCount(1); return; }
    if (!start || end || date <= start) { setStart(date); setEnd(null); return; }
    setEnd(date);
  }
  function clearSelection() { setStart(null); setEnd(null); setDay(null); setSlotStart(null); setSlotCount(1); setPriceState(null); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!period || !price?.available) return;
    setSaving(true); setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      await ensureApiUser(token);
      const response = await fetch(`${API_BASE_URL}/api/v1/bookings`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ listingId: listing.id, startAt: period.startAt, endAt: period.endAt, guestCount: guests }) });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        if (body?.error?.code === "BOOKING_PERIOD_UNAVAILABLE") { setError(t("avail.justBooked")); clearSelection(); calendar.reload(); slots.reload(); return; }
        throw new Error(body?.error?.message ?? t("avail.sendFailed"));
      }
      setSent({ reference: body.data.bookingReference, total: `${body.data.currency} ${body.data.totalPrice}` });
      clearSelection(); calendar.reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("avail.sendFailed")); }
    finally { setSaving(false); }
  }

  if (!isLoaded || (calendar.status === "loading" && !meta)) return <div className="avail-panel" role="status" aria-label={t("avail.loading")}><span className="skeleton" style={{ height: 260 }} aria-hidden="true" /></div>;
  if (!isSignedIn) return <div className="avail-panel"><p>{t("avail.signInToBook")}</p><Link className="button" href={`/sign-in?redirect_url=/listings/${listing.id}`}>{t("avail.signIn")}</Link></div>;
  if (calendar.status === "error" && !meta) return <div className="avail-panel avail-note" role="alert"><p>{t("avail.loadError")}</p><button type="button" className="button secondary" onClick={calendar.reload}>{t("state.retry")}</button></div>;
  if (!meta) return null;
  if (!meta.openForBooking) return <div className="avail-panel avail-note" role="status"><p>{t(`avail.notOpen.${meta.closedReason ?? "NO_HOURS"}` as never)}</p></div>;

  const unitLabel = stays ? (meta.unit === "NIGHT" ? t("avail.nights", { n: end && start ? formatNumber(lang, nightsBetween(start, end)) : "" }) : t("avail.days", { n: end && start ? formatNumber(lang, nightsBetween(start, end)) : "" })) : "";
  const fullDay = (key: DateKey) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));
  const step = stays ? (!start ? t("avail.pickCheckIn") : !end ? t("avail.pickCheckOut") : t("avail.summary")) : !day ? t("avail.pickDay") : t("avail.pickTime");

  return (
    <section className="avail-panel" aria-labelledby={`panel-${listing.id}`}>
      <h3 id={`panel-${listing.id}`} className="avail-step" aria-live="polite">{step}</h3>
      <MonthCalendar
        month={month} onMonthChange={setMonth} days={calendar.days} mode={stays ? "range" : "single"}
        start={stays ? start : day} end={stays ? end : null}
        isSelectable={isSelectable} explain={explain} onSelect={selectDate}
        minMonth={minMonth} maxMonth={maxMonth} loading={calendar.status === "loading"} legend={stays ? STAY_LEGEND : SLOT_LEGEND}
      />
      {calendar.status === "error" && <p className="avail-note" role="alert">{t("avail.loadError")} <button type="button" className="link-button" onClick={calendar.reload}>{t("state.retry")}</button></p>}

      {!stays && day && (
        <div className="avail-block">
          <SlotPicker slots={slotList} selected={slotStart} onSelect={(value) => { setSlotStart(value); setSlotCount(1); }} status={slots.status === "idle" ? "loading" : slots.status} onRetry={slots.reload} showRange={!!meta.fixedSession} legend={fullDay(day)} />
          {counts.length > 1 && (
            <label className="avail-field">{t("avail.duration")}
              <select value={activeCount} onChange={(event) => setSlotCount(Number(event.target.value))}>
                {counts.map((count) => <option key={count} value={count}>{t("avail.hoursN", { n: formatNumber(lang, (count * (meta.slotMinutes ?? 60)) / 60) })}</option>)}
              </select>
            </label>
          )}
        </div>
      )}

      {period && (
        <form className="avail-summary" onSubmit={submit}>
          <h4>{t("avail.summary")}</h4>
          <dl>
            {stays && start && end ? (<>
              <div><dt>{t("avail.checkIn")}</dt><dd>{fullDay(start)} · {formatTime(period.startAt, locale)}</dd></div>
              <div><dt>{t("avail.checkOut")}</dt><dd>{fullDay(end)} · {formatTime(period.endAt, locale)}</dd></div>
              <div><dt>{meta.unit === "NIGHT" ? t("avail.nights", { n: "" }).trim() : t("avail.days", { n: "" }).trim()}</dt><dd>{unitLabel}</dd></div>
            </>) : day && (<>
              <div><dt>{t("avail.pickDay")}</dt><dd>{fullDay(day)}</dd></div>
              <div><dt>{t("avail.pickTime")}</dt><dd>{t("avail.timeRange", { start: formatTime(period.startAt, locale), end: formatTime(period.endAt, locale) })}</dd></div>
            </>)}
          </dl>
          <label className="avail-field">{t("avail.guests")}
            <input type="number" inputMode="numeric" min={1} max={listing.capacity ?? undefined} value={guests} onChange={(event) => setGuests(Math.max(1, Number(event.target.value) || 1))} required />
          </label>
          {checking && <p role="status" className="avail-note">{t("avail.checking")}</p>}
          {price?.available && <p role="status" className="avail-total">{t("avail.total")}: <strong>{price.currency} {price.totalPrice}</strong></p>}
          {price && !price.available && <p role="alert" className="avail-error">{price.reason ?? t("avail.unavailable")}</p>}
          <p className="avail-note">{t("avail.approvalNote")}</p>
          <div className="avail-actions">
            <button className="button" type="submit" disabled={saving || checking || !price?.available}>{saving ? t("avail.sending") : t("avail.request")}</button>
            <button className="button secondary" type="button" onClick={clearSelection}>{t("avail.clear")}</button>
          </div>
        </form>
      )}

      {error && <p role="alert" className="avail-error">{error}</p>}
      {sent && <div role="status" className="avail-success"><strong>{t("avail.sentTitle")}</strong><p>{t("avail.sentBody", { ref: sent.reference, total: sent.total })}</p><Link href="/bookings">{t("avail.viewBookings")}</Link></div>}
    </section>
  );
}
