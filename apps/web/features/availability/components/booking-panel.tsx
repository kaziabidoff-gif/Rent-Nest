"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import {
  addDays,
  monthOf,
  todayKey,
  type DateKey,
  type DayStatus,
  type MonthKey,
} from "../calendar-math";
import { formatDay } from "../format-day";
import { useBookingRequest } from "../use-booking-request";
import { useBookingSelection } from "../use-booking-selection";
import { useListingCalendar } from "../use-listing-calendar";
import { usePriceCheck } from "../use-price-check";
import { BookingSummary, type OptionalExtra } from "./booking-summary";
import { MonthCalendar } from "./month-calendar";
import { SignInToRequest } from "./sign-in-to-request";
import { SlotPicker } from "./slot-picker";

export type { OptionalExtra };
type Listing = {
  id: string;
  capacity: number | null;
  optionalExtras: OptionalExtra[];
  instantBooking: boolean;
};

const SLOT_LEGEND: DayStatus[] = ["AVAILABLE", "LIMITED", "FULL", "BLOCKED", "CLOSED"];
const STAY_LEGEND: DayStatus[] = ["AVAILABLE", "BOOKED", "BLOCKED", "CLOSED"];

/** Replaces the old free-form date inputs: pick from a calendar that only offers what the server will accept. */
export function BookingPanel({ listing }: { listing: Listing }) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const { isLoaded, isSignedIn } = useAuth();
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [guests, setGuests] = useState(1);
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const calendar = useListingCalendar(listing.id, month);
  const { meta } = calendar;
  const selection = useBookingSelection(listing.id, calendar);
  const { stays, period, counts, activeCount, slots } = selection;
  const {
    price,
    checking,
    reset: resetPrice,
  } = usePriceCheck(listing.id, period, guests, extraIds);
  const request = useBookingRequest();
  const router = useRouter();
  const signedOut = isLoaded && !isSignedIn;

  const minMonth = monthOf(todayKey());
  const maxMonth = monthOf(addDays(todayKey(), meta?.maxAdvanceDays ?? 365));

  function explain(date: DateKey) {
    const status = calendar.days[date]?.status ?? "CLOSED";
    if (stays && selection.start && !selection.end && date > selection.start)
      return t("avail.reason.checkout");
    return t(`avail.reason.${status}` as never, { days: meta?.maxAdvanceDays ?? 365 });
  }

  function selectDate(date: DateKey) {
    request.dismiss();
    selection.selectDate(date);
  }

  function clearSelection() {
    selection.clear();
    resetPrice();
  }

  function changeExtra(id: string, checked: boolean) {
    setExtraIds((current) =>
      checked ? [...current, id] : current.filter((other) => other !== id),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSignedIn || !period || !price?.available) return;
    void request.send({
      listingId: listing.id,
      period,
      guests,
      extraIds,
      onTaken: () => {
        clearSelection();
        calendar.reload();
        slots.reload();
      },
      onSent: (bookingId) => {
        // An instant booking is paid for right away, on its own page.
        if (listing.instantBooking) return router.push(`/bookings/${bookingId}`);
        clearSelection();
        calendar.reload();
      },
    });
  }

  if (calendar.status === "loading" && !meta)
    return (
      <div className="avail-panel" role="status" aria-label={t("avail.loading")}>
        <span className="skeleton" style={{ height: 260 }} aria-hidden="true" />
      </div>
    );
  if (calendar.status === "error" && !meta)
    return (
      <div className="avail-panel avail-note" role="alert">
        <p>{t("avail.loadError")}</p>
        <button type="button" className="button secondary" onClick={calendar.reload}>
          {t("state.retry")}
        </button>
      </div>
    );
  if (!meta) return null;
  if (!meta.openForBooking)
    return (
      <div className="avail-panel avail-note" role="status">
        <p>{t(`avail.notOpen.${meta.closedReason ?? "NO_HOURS"}` as never)}</p>
        <div className="avail-actions">
          <button className="button" type="button" disabled>
            {t("avail.request")}
          </button>
        </div>
      </div>
    );

  function stepTitle() {
    if (!stays) return !selection.day ? t("avail.pickDay") : t("avail.pickTime");
    if (!selection.start) return t("avail.pickCheckIn");
    return !selection.end ? t("avail.pickCheckOut") : t("avail.summary");
  }

  return (
    <section className="avail-panel" aria-labelledby={`panel-${listing.id}`}>
      <h3 id={`panel-${listing.id}`} className="avail-step" aria-live="polite">
        {stepTitle()}
      </h3>
      <MonthCalendar
        month={month}
        onMonthChange={setMonth}
        days={calendar.days}
        mode={stays ? "range" : "single"}
        start={stays ? selection.start : selection.day}
        end={stays ? selection.end : null}
        isSelectable={selection.isSelectable}
        explain={explain}
        onSelect={selectDate}
        minMonth={minMonth}
        maxMonth={maxMonth}
        loading={calendar.status === "loading"}
        legend={stays ? STAY_LEGEND : SLOT_LEGEND}
      />
      {calendar.status === "error" && (
        <p className="avail-note" role="alert">
          {t("avail.loadError")}{" "}
          <button type="button" className="link-button" onClick={calendar.reload}>
            {t("state.retry")}
          </button>
        </p>
      )}

      {!stays && selection.day && (
        <div className="avail-block">
          <SlotPicker
            slots={selection.slotList}
            selected={selection.slotStart}
            onSelect={selection.selectSlot}
            status={slots.status === "idle" ? "loading" : slots.status}
            onRetry={slots.reload}
            showRange={!!meta.fixedSession}
            legend={formatDay(selection.day, locale)}
          />
          {counts.length > 1 && (
            <label className="avail-field">
              {t("avail.duration")}
              <select
                value={activeCount}
                onChange={(event) => selection.setSlotCount(Number(event.target.value))}
              >
                {counts.map((count) => (
                  <option key={count} value={count}>
                    {t("avail.hoursN", {
                      n: formatNumber(lang, (count * (meta.slotMinutes ?? 60)) / 60),
                    })}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {period && (
        <BookingSummary
          listing={listing}
          meta={meta}
          period={period}
          stays={stays}
          start={selection.start}
          end={selection.end}
          day={selection.day}
          guests={guests}
          onGuestsChange={setGuests}
          extraIds={extraIds}
          onExtraChange={changeExtra}
          price={price}
          checking={checking}
          saving={request.saving}
          isLoaded={!!isLoaded}
          signedOut={!!signedOut}
          onSubmit={submit}
          onClear={clearSelection}
        />
      )}

      {!period && (
        <div className="avail-actions">
          {signedOut ? (
            <SignInToRequest listingId={listing.id} />
          ) : (
            <button
              className="button"
              type="button"
              disabled
              aria-describedby={`pick-hint-${listing.id}`}
            >
              {t("avail.request")}
            </button>
          )}
          <p id={`pick-hint-${listing.id}`} className="avail-note">
            {stays ? t("avail.pickDatesHint") : t("avail.pickTimeHint")}
          </p>
        </div>
      )}

      {request.error && (
        <p role="alert" className="avail-error">
          {request.error}
        </p>
      )}
      {request.sent && !listing.instantBooking && (
        <div role="status" className="avail-success">
          <strong>{t("avail.sentTitle")}</strong>
          <p>{t("avail.sentBody", { ref: request.sent.reference, total: request.sent.total })}</p>
          <Link href="/bookings">{t("avail.viewBookings")}</Link>
        </div>
      )}
    </section>
  );
}
