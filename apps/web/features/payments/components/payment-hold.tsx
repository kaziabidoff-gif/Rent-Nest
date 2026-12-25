"use client";

import { ContactNotice } from "@/features/messages/components/contact-notice";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { formatTaka, paymentsApi, type PaymentOptions } from "../payments.api";
import { clock, countsDown, payBy } from "../hold-time";
import "../payments.css";

type Props = {
  bookingId: string;
  listingId: string;
  expiresAt: string;
  amount: string;
  /** Seats of an experience, or the dates of a stay or venue. */
  seats: boolean;
  onChange: () => void;
};

/** Shows how long a booking is held and lets the guest pay or give it up. */
export function PaymentHold({ bookingId, listingId, expiresAt, amount, seats, onChange }: Props) {
  const { t, lang } = useT();
  const { getToken } = useAuth();
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<PaymentOptions | null>(null);
  useEffect(() => {
    let left = false;
    paymentsApi
      .options()
      .then((value) => {
        if (!left) setOptions(value);
      })
      .catch((cause: unknown) => {
        if (!left) setError(cause instanceof Error ? cause.message : t("hold.failed"));
      });
    return () => {
      left = true;
    };
  }, [t]);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  async function run(action: (token: string, bookingId: string) => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      await action(token, bookingId);
      onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("hold.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      const { paymentUrl } = await paymentsApi.start(token, [bookingId]);
      window.location.assign(paymentUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("hold.failed"));
      setBusy(false);
    }
  }

  const left = now === null ? null : new Date(expiresAt).getTime() - now;
  if (left !== null && left <= 0)
    return (
      <section className="booking-box">
        <p role="status">{t(seats ? "hold.over" : "hold.overDates")}</p>
        <Link className="button" href={`/listings/${listingId}`}>
          {t(seats ? "hold.again" : "hold.againDates")}
        </Link>
      </section>
    );
  return (
    <section className="booking-box" aria-labelledby={`hold-${bookingId}`}>
      <h2 id={`hold-${bookingId}`}>{t(seats ? "hold.title" : "hold.titleDates")}</h2>
      <p className="booking-box-time" role="timer">
        {left === null
          ? "…"
          : countsDown(left)
            ? t("hold.left", { time: clock(left) })
            : t("hold.payBy", { time: payBy(lang, expiresAt) })}
      </p>
      {options && (
        <p className="booking-box-note">
          {t(options.gateway ? "pay.testNote" : options.simulated ? "hold.simulated" : "pay.none")}
        </p>
      )}
      {options?.gateway && <p className="booking-box-note">{t("pay.rules")}</p>}
      <ContactNotice />
      <div className="avail-actions">
        {options?.gateway && (
          <button type="button" className="button" disabled={busy} onClick={() => void pay()}>
            {busy ? t("pay.opening") : t("pay.button", { amount: formatTaka(lang, amount) })}
          </button>
        )}
        {options && !options.gateway && options.simulated && (
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void run(paymentsApi.confirmSimulated)}
          >
            {busy ? t("hold.confirming") : t("hold.confirm")}
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => void run(paymentsApi.release)}
        >
          {t(seats ? "hold.release" : "hold.releaseDates")}
        </button>
      </div>
      {error && (
        <p role="alert" className="avail-error">
          {error}
        </p>
      )}
    </section>
  );
}
