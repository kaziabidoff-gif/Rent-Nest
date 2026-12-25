"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { IconButton } from "@/shared/ui/button/icon-button";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import {
  addDays,
  monthOf,
  todayKey,
  type DateKey,
  type DayStatus,
  type MonthKey,
} from "@/features/availability/calendar-math";
import type { OptionalExtra } from "@/features/availability/components/booking-panel";
import { MonthCalendar } from "@/features/availability/components/month-calendar";
import { formatTime } from "@/features/availability/components/slot-picker";
import { useDaySlots } from "@/features/availability/use-day-slots";
import { useListingCalendar } from "@/features/availability/use-listing-calendar";
import { PriceLines } from "@/features/bookings/components/price-lines";
import { seatsApi, type SeatCheck, type SeatRequest } from "../experiences.api";

const LEGEND: DayStatus[] = ["AVAILABLE", "LIMITED", "FULL", "CLOSED"];
const DAYS_SHOWN = 5;
type Props = {
  listing: { id: string; maxGuests: number; optionalExtras: OptionalExtra[] };
  /** A time already chosen elsewhere on the page. */
  initial?: { date: DateKey; startAt: string } | null;
};

/** Pick a day, a time and a number of seats, then hold them. The booking page takes over from there. */
export function SeatBooking({ listing, initial = null }: Props) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const router = useRouter();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [month, setMonth] = useState<MonthKey>(() => monthOf(initial?.date ?? todayKey()));
  const [day, setDay] = useState<DateKey | null>(initial?.date ?? null);
  const [startAt, setStartAt] = useState<string | null>(initial?.startAt ?? null);
  const [allDates, setAllDates] = useState(false);
  const [guests, setGuests] = useState(1);
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [answer, setAnswer] = useState<{ request: SeatRequest; value: SeatCheck } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const calendar = useListingCalendar(listing.id, month);
  const { meta } = calendar;
  const open = (date: DateKey) =>
    ["AVAILABLE", "LIMITED"].includes(calendar.days[date]?.status ?? "");
  const openDays = Object.keys(calendar.days)
    .filter((date) => date >= todayKey() && open(date))
    .sort();
  // Until the person picks, the first open day is shown.
  const shownDay = day ?? openDays[0] ?? null;
  const slots = useDaySlots(listing.id, shownDay);
  const times = (slots.data?.slots ?? []).filter((slot) => slot.status === "AVAILABLE");

  // The price answers one exact request; until it does, the button waits.
  const request = useMemo<SeatRequest | null>(
    () => (startAt ? { startAt, guestCount: guests, extraChargeIds: extraIds } : null),
    [startAt, guests, extraIds],
  );
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    seatsApi
      .check(listing.id, request, controller.signal)
      .then((value) => setAnswer({ request, value }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setAnswer({
            request,
            value: {
              available: false,
              reason: cause instanceof Error ? cause.message : t("avail.unavailable"),
            },
          });
      });
    return () => controller.abort();
  }, [listing.id, request, t]);
  const price = answer && answer.request === request ? answer.value : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request || !price?.available) return;
    setSaving(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      await ensureApiUser(token);
      const booking = await seatsApi.hold(token, listing.id, request, crypto.randomUUID());
      router.push(`/bookings/${booking.id}`);
    } catch (cause) {
      setSaving(false);
      if (cause instanceof ApiError && cause.status === 409) {
        setError(`${cause.message} ${t("exp.refreshed")}`);
        setStartAt(null);
        calendar.reload();
        slots.reload();
        return;
      }
      setError(cause instanceof Error ? cause.message : t("hold.failed"));
    }
  }

  if (!meta) {
    return calendar.status === "error" ? (
      <div className="avail-panel avail-note" role="alert">
        <p>{t("avail.loadError")}</p>
        <button type="button" className="button secondary" onClick={calendar.reload}>
          {t("state.retry")}
        </button>
      </div>
    ) : (
      <div className="avail-panel" role="status" aria-label={t("avail.loading")}>
        <span className="skeleton" style={{ height: 260 }} aria-hidden="true" />
      </div>
    );
  }
  if (!meta.openForBooking)
    return (
      <div className="avail-panel avail-note" role="status">
        <p>{t(`avail.notOpen.${meta.closedReason ?? "NO_HOURS"}` as never)}</p>
      </div>
    );

  const chipDays = openDays.slice(0, DAYS_SHOWN);
  if (day && !chipDays.includes(day)) chipDays[chipDays.length - 1] = day;
  const format = (date: DateKey, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
      new Date(`${date}T00:00:00Z`),
    );
  const chooseDay = (date: DateKey) => {
    setDay(date);
    setStartAt(null);
    setError("");
  };
  return (
    <section className="seat-booking" aria-label={t("exp.pickDay")}>
      <b className="seat-label">{t("page.day")}</b>
      <div className="seat-days">
        {chipDays.map((date) => (
          <button
            key={date}
            type="button"
            aria-pressed={date === shownDay}
            onClick={() => chooseDay(date)}
          >
            <span>{format(date, { weekday: "short" })}</span>
            <b>{format(date, { day: "numeric" })}</b>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="seat-more"
        aria-expanded={allDates}
        onClick={() => setAllDates(!allDates)}
      >
        {t(allDates ? "page.fewerDates" : "page.moreDates")}
      </button>
      {allDates && (
        <MonthCalendar
          month={month}
          onMonthChange={setMonth}
          days={calendar.days}
          mode="single"
          start={shownDay}
          end={null}
          isSelectable={open}
          explain={(date) =>
            t(`avail.reason.${calendar.days[date]?.status ?? "CLOSED"}` as never, {
              days: meta.maxAdvanceDays,
            })
          }
          onSelect={(date) => {
            chooseDay(date);
            setAllDates(false);
          }}
          minMonth={monthOf(todayKey())}
          maxMonth={monthOf(addDays(todayKey(), meta.maxAdvanceDays))}
          loading={calendar.status === "loading"}
          legend={LEGEND}
        />
      )}

      <b className="seat-label">{t("page.time")}</b>
      {slots.status === "error" ? (
        <p className="avail-note" role="alert">
          {t("avail.loadError")}{" "}
          <button type="button" className="link-button" onClick={slots.reload}>
            {t("state.retry")}
          </button>
        </p>
      ) : slots.status === "loading" ? (
        <span className="skeleton" style={{ height: 50 }} aria-label={t("avail.loading")} />
      ) : times.length === 0 ? (
        <p className="avail-note" role="status">
          {t("avail.noSlots")}
        </p>
      ) : (
        <div className="seat-times">
          {times.map((slot) => (
            <button
              key={slot.startAt}
              type="button"
              aria-pressed={slot.startAt === startAt}
              onClick={() => {
                setDay(shownDay);
                setStartAt(slot.startAt);
                setError("");
              }}
            >
              <b>{formatTime(slot.startAt, locale)}</b>
              {slot.seatsLeft !== undefined && (
                <span>
                  {t(slot.seatsLeft === 1 ? "exp.seatLeft" : "exp.seatsLeft", {
                    n: formatNumber(lang, slot.seatsLeft),
                  })}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="seat-count">
        <b>{t("page.seats")}</b>
        <span>
          <IconButton
            label={t("page.fewerSeats")}
            disabled={guests <= 1}
            onClick={() => setGuests(guests - 1)}
          >
            <SymbolIcon name="minus" size={20} />
          </IconButton>
          <b aria-live="polite">{formatNumber(lang, guests)}</b>
          <IconButton
            label={t("page.moreSeats")}
            disabled={guests >= listing.maxGuests}
            onClick={() => setGuests(guests + 1)}
          >
            <SymbolIcon name="plus" size={20} />
          </IconButton>
        </span>
      </div>
      {request && (
        <form className="avail-summary" onSubmit={submit}>
          {listing.optionalExtras.length > 0 && (
            <fieldset className="avail-extras">
              <legend>{t("avail.extras")}</legend>
              {listing.optionalExtras.map((extra) => (
                <label key={extra.id}>
                  <input
                    type="checkbox"
                    checked={extraIds.includes(extra.id)}
                    onChange={(event) =>
                      setExtraIds((current) =>
                        event.target.checked
                          ? [...current, extra.id]
                          : current.filter((id) => id !== extra.id),
                      )
                    }
                  />
                  <span>{extra.name}</span> <span className="muted">{extra.price}</span>
                </label>
              ))}
            </fieldset>
          )}
          {!price && (
            <p role="status" className="avail-note">
              {t("avail.checking")}
            </p>
          )}
          {price?.available && price.lines && <PriceLines lines={price.lines} />}
          {price?.available && (
            <p role="status" className="avail-total">
              {t("avail.total")}:{" "}
              <strong>
                {price.currency} {price.totalPrice}
              </strong>
            </p>
          )}
          {price && !price.available && (
            <p role="alert" className="avail-error">
              {price.reason ?? t("avail.unavailable")}
            </p>
          )}
          <p className="avail-note">{t("exp.holdNote")}</p>
          <div className="avail-actions">
            {isLoaded && !isSignedIn ? (
              <Link className="button" href={`/sign-in?redirect_url=/listings/${listing.id}`}>
                {t("exp.signIn")}
              </Link>
            ) : (
              <button
                className="button"
                type="submit"
                disabled={!isLoaded || saving || !price?.available}
              >
                {saving ? t("exp.holding") : t("exp.hold")}
              </button>
            )}
          </div>
        </form>
      )}
      {!request && (
        <div className="avail-actions">
          <button className="button" type="button" disabled>
            {t("exp.hold")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="avail-error">
          {error}
        </p>
      )}
      <p className="avail-note">{t("exp.together")}</p>
    </section>
  );
}
