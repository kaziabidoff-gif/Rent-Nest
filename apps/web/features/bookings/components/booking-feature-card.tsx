"use client";

import Link from "next/link";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { coverImageUrl } from "../../listings/listing-format";
import {
  bookingDisplayPrice,
  bookingStatusKey,
  bookingStatusTone,
  canCustomerCancelBooking,
  formatBookingRange,
  formatLocationLine,
} from "../customer-bookings.helpers";
import type { CustomerBooking } from "../customer-bookings.types";

type BookingFeatureCardProps = {
  booking: CustomerBooking;
  nowMs: number;
  busy: boolean;
  onCancel: (booking: CustomerBooking) => void;
};

export function BookingFeatureCard({ booking, nowMs, busy, onCancel }: BookingFeatureCardProps) {
  const { t, lang } = useT();
  const cover = coverImageUrl(booking.listing.media);
  const statusKey = bookingStatusKey(booking.status);
  const statusText = statusKey ? t(statusKey) : booking.status.replaceAll("_", " ");
  const tone = bookingStatusTone(booking.status);
  const price = bookingDisplayPrice(booking, lang);
  const canCancel = canCustomerCancelBooking(booking, nowMs);
  const isExperience = booking.listing.listingType === "EXPERIENCE";
  const paymentNote = booking.payment?.refund
    ? t("bookings.payStatus.refunded")
    : booking.payment
      ? t("bookings.payStatus.paid")
      : booking.status === "AWAITING_PAYMENT"
        ? t("bookings.payStatus.unpaid")
        : null;

  return (
    <article className="cb-booking-card">
      <Link
        href={`/bookings/${booking.id}`}
        className="cb-booking-cover-link"
        aria-label={booking.listing.title}
      >
        <div className={`cb-booking-cover${isExperience ? " is-experience" : ""}`}>
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers can be external https URLs or signed R2 URLs
            <img src={cover} alt="" loading="lazy" />
          ) : (
            <SymbolIcon name={isExperience ? "experience" : "stay"} size={44} />
          )}
          <div className="cb-cover-badges">
            <span className={`cb-status-pill is-${tone}`}>{statusText}</span>
            {paymentNote && <span className="cb-pay-pill">{paymentNote}</span>}
          </div>
        </div>
      </Link>

      <div className="cb-booking-body">
        <div className="cb-booking-head">
          <div className="cb-booking-meta">
            <h3>
              <Link href={`/bookings/${booking.id}`}>{booking.listing.title}</Link>
            </h3>
            <p className="cb-meta-line">
              <SymbolIcon name="pin" size={16} />
              <span>{formatLocationLine(booking.listing)}</span>
            </p>
            <p className="cb-meta-line">
              <SymbolIcon name="calendar" size={16} />
              <span>{formatBookingRange(lang, booking.startAt, booking.endAt)}</span>
            </p>
            <p className="cb-meta-line">
              <SymbolIcon name="group" size={16} />
              <span>
                {t(booking.guestCount === 1 ? "bookings.guests.one" : "bookings.guests.many", {
                  n: formatNumber(lang, booking.guestCount),
                })}
                {" · "}
                {t("bookings.ref", { ref: booking.bookingReference })}
              </span>
            </p>
          </div>

          <div className="cb-price-badge">
            <b>{price.amount}</b>
            <span>{t(`bookings.unit.${price.unit}`)}</span>
          </div>
        </div>

        <div className="cb-booking-actions">
          {booking.status === "AWAITING_PAYMENT" && (
            <Link className="button" href={`/bookings/${booking.id}`}>
              {t("bookings.payNow")}
            </Link>
          )}
          <Link className="button secondary" href={`/bookings/${booking.id}`}>
            {t("bookings.details")}
          </Link>
          {canCancel && (
            <button
              type="button"
              className="button secondary cb-cancel-btn"
              disabled={busy}
              onClick={() => onCancel(booking)}
            >
              {t("bookings.cancel")}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
