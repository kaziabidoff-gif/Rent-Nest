"use client";

import { ContactNotice } from "@/features/messages/components/contact-notice";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { formatTaka, paymentsApi, type PaymentOptions } from "@/features/payments/payments.api";
import { seatsApi } from "../experiences.api";
import "../experiences.css";

type Props = {
  bookingId: string;
  listingId: string;
  expiresAt: string;
  amount: string;
  onChange: () => void;
};
const clock = (ms: number) =>
  `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** Counts down a ten-minute seat hold and lets the guest finish or give the seats back. */
export function SeatHold({ bookingId, listingId, expiresAt, amount, onChange }: Props) {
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
      <section className="seat-hold">
        <p role="status">{t("hold.over")}</p>
        <Link className="button" href={`/listings/${listingId}`}>
          {t("hold.again")}
        </Link>
      </section>
    );
  return (
    <section className="seat-hold" aria-labelledby={`hold-${bookingId}`}>
      <h2 id={`hold-${bookingId}`}>{t("hold.title")}</h2>
      <p className="seat-hold-time" role="timer">
        {left === null ? "…" : t("hold.left", { time: clock(left) })}
      </p>
      {options && (
        <p className="seat-hold-note">
          {t(options.gateway ? "pay.testNote" : options.simulated ? "hold.simulated" : "pay.none")}
        </p>
      )}
      {options?.gateway && <p className="seat-hold-note">{t("pay.rules")}</p>}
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
            onClick={() => void run(seatsApi.confirm)}
          >
            {busy ? t("hold.confirming") : t("hold.confirm")}
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => void run(seatsApi.release)}
        >
          {t("hold.release")}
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
