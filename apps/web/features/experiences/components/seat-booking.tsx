"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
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
import { SlotPicker } from "@/features/availability/components/slot-picker";
import { useDaySlots } from "@/features/availability/use-day-slots";
import { useListingCalendar } from "@/features/availability/use-listing-calendar";
import { PriceLines } from "@/features/bookings/components/price-lines";
import { seatsApi, type SeatCheck, type SeatRequest } from "../experiences.api";

const LEGEND: DayStatus[] = ["AVAILABLE", "LIMITED", "FULL", "CLOSED"];
type Props = { listing: { id: string; maxGuests: number; optionalExtras: OptionalExtra[] } };

/** Pick a day, a time and a number of seats, then hold them. The booking page takes over from there. */
export function SeatBooking({ listing }: Props) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const router = useRouter();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [day, setDay] = useState<DateKey | null>(null);
  const [startAt, setStartAt] = useState<string | null>(null);
  const [guests, setGuests] = useState(1);
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [answer, setAnswer] = useState<{ request: SeatRequest; value: SeatCheck } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const calendar = useListingCalendar(listing.id, month);
  const slots = useDaySlots(listing.id, day);
  const { meta } = calendar;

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

  const open = (date: DateKey) =>
    ["AVAILABLE", "LIMITED"].includes(calendar.days[date]?.status ?? "");
  const dayLabel = day
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
        new Date(`${day}T00:00:00Z`),
      )
    : undefined;
  return (
    <section className="avail-panel" aria-labelledby={`seats-${listing.id}`}>
      <h3 id={`seats-${listing.id}`} className="avail-step" aria-live="polite">
        {!day ? t("exp.pickDay") : !startAt ? t("exp.pickTime") : t("exp.yourSeats")}
      </h3>
      <MonthCalendar
        month={month}
        onMonthChange={setMonth}
        days={calendar.days}
        mode="single"
        start={day}
        end={null}
        isSelectable={open}
        explain={(date) =>
          t(`avail.reason.${calendar.days[date]?.status ?? "CLOSED"}` as never, {
            days: meta.maxAdvanceDays,
          })
        }
        onSelect={(date) => {
          setDay(date);
          setStartAt(null);
          setError("");
        }}
        minMonth={monthOf(todayKey())}
        maxMonth={monthOf(addDays(todayKey(), meta.maxAdvanceDays))}
        loading={calendar.status === "loading"}
        legend={LEGEND}
      />
      {day && (
        <div className="avail-block">
          <SlotPicker
            slots={slots.data?.slots ?? []}
            selected={startAt}
            onSelect={(value) => {
              setStartAt(value);
              setError("");
            }}
            status={slots.status === "idle" ? "loading" : slots.status}
            onRetry={slots.reload}
            showRange
            legend={dayLabel}
          />
        </div>
      )}
      {request && (
        <form className="avail-summary" onSubmit={submit}>
          <label className="avail-field">
            {t("avail.guests")}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={listing.maxGuests}
              value={guests}
              onChange={(event) =>
                setGuests(
                  Math.min(
                    listing.maxGuests,
                    Math.max(1, Math.floor(Number(event.target.value)) || 1),
                  ),
                )
              }
              required
            />
          </label>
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
      {error && (
        <p role="alert" className="avail-error">
          {error}
        </p>
      )}
      <p className="avail-note">{t("exp.together")}</p>
    </section>
  );
}
