import type { FormEvent } from "react";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { PriceLines } from "@/features/bookings/components/price-lines";
import type { ListingCalendar, PriceCheck } from "../availability.api";
import { nightsBetween, type DateKey } from "../calendar-math";
import { formatDay } from "../format-day";
import type { BookingPeriod } from "../use-booking-selection";
import { SignInToRequest } from "./sign-in-to-request";
import { formatTime } from "./slot-picker";

export type OptionalExtra = { id: string; name: string; price: string };

type Props = {
  listing: {
    id: string;
    capacity: number | null;
    optionalExtras: OptionalExtra[];
    instantBooking: boolean;
  };
  meta: Pick<ListingCalendar, "unit">;
  period: BookingPeriod;
  stays: boolean;
  start: DateKey | null;
  end: DateKey | null;
  day: DateKey | null;
  guests: number;
  onGuestsChange: (guests: number) => void;
  extraIds: string[];
  onExtraChange: (id: string, checked: boolean) => void;
  price: PriceCheck | null;
  checking: boolean;
  saving: boolean;
  isLoaded: boolean;
  signedOut: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClear: () => void;
};

/** "3 nights" or "1 day", in the reader's language. */
function useStayLength(unit: ListingCalendar["unit"], start: DateKey | null, end: DateKey | null) {
  const { t, lang } = useT();
  const count = start && end ? nightsBetween(start, end) : 0;
  const one = count === 1;
  const nightKey = one ? "avail.night1" : "avail.nights";
  const dayKey = one ? "avail.day1" : "avail.days";
  return t(unit === "NIGHT" ? nightKey : dayKey, { n: formatNumber(lang, count) });
}

/** The chosen period, guests, extras and price, and the button that sends the request. */
export function BookingSummary({
  listing,
  meta,
  period,
  stays,
  start,
  end,
  day,
  guests,
  onGuestsChange,
  extraIds,
  onExtraChange,
  price,
  checking,
  saving,
  isLoaded,
  signedOut,
  onSubmit,
  onClear,
}: Props) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const unitLabel = useStayLength(meta.unit, start, end);

  return (
    <form className="avail-summary" onSubmit={onSubmit}>
      <h4>{t("avail.summary")}</h4>
      <dl>
        {stays && start && end ? (
          <>
            <div>
              <dt>{t("avail.checkIn")}</dt>
              <dd>
                {formatDay(start, locale)} · {formatTime(period.startAt, locale)}
              </dd>
            </div>
            <div>
              <dt>{t("avail.checkOut")}</dt>
              <dd>
                {formatDay(end, locale)} · {formatTime(period.endAt, locale)}
              </dd>
            </div>
            <div>
              <dt>{meta.unit === "NIGHT" ? t("avail.nightsLabel") : t("avail.daysLabel")}</dt>
              <dd>{unitLabel}</dd>
            </div>
          </>
        ) : (
          day && (
            <>
              <div>
                <dt>{t("avail.pickDay")}</dt>
                <dd>{formatDay(day, locale)}</dd>
              </div>
              <div>
                <dt>{t("avail.pickTime")}</dt>
                <dd>
                  {t("avail.timeRange", {
                    start: formatTime(period.startAt, locale),
                    end: formatTime(period.endAt, locale),
                  })}
                </dd>
              </div>
            </>
          )
        )}
      </dl>
      <label className="avail-field">
        {t("avail.guests")}
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={listing.capacity ?? undefined}
          value={guests}
          onChange={(event) => onGuestsChange(Math.max(1, Number(event.target.value) || 1))}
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
                onChange={(event) => onExtraChange(extra.id, event.target.checked)}
              />
              <span>{extra.name}</span> <span className="muted">{extra.price}</span>
            </label>
          ))}
        </fieldset>
      )}
      {checking && (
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
      <p className="avail-note">
        {t(listing.instantBooking ? "avail.instantNote" : "avail.approvalNote")}
      </p>
      <p className="avail-note">{t("pay.rules")}</p>
      <div className="avail-actions">
        {signedOut ? (
          <SignInToRequest listingId={listing.id} />
        ) : (
          <button
            className="button"
            type="submit"
            disabled={!isLoaded || saving || checking || !price?.available}
          >
            {saving
              ? t("avail.sending")
              : t(listing.instantBooking ? "avail.instantButton" : "avail.request")}
          </button>
        )}
        <button className="button secondary" type="button" onClick={onClear}>
          {t("avail.clear")}
        </button>
      </div>
    </form>
  );
}
