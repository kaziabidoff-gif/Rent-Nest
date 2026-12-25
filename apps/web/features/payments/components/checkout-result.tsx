"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "../../../shared/i18n/provider";
import { formatTaka, paymentsApi, type Checkout } from "../payments-api";

const CHECK_EVERY_MS = 3_000;
const MAX_CHECKS = 20;

/** Where guests land after the payment page. The API has the answer; this waits for it. */
export function CheckoutResult({ id }: { id: string }) {
  const { t, lang } = useT();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [checks, setChecks] = useState(0);
  const [error, setError] = useState("");
  const waiting = !checkout || checkout.status === "PENDING";

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !waiting || checks >= MAX_CHECKS) return;
    let left = false;
    const timer = setTimeout(
      () =>
        void (async () => {
          try {
            const token = await getToken();
            if (!token) throw new Error(t("avail.sessionExpired"));
            const value = await paymentsApi.get(token, id);
            if (!left) {
              setCheckout(value);
              setError("");
            }
          } catch (cause) {
            if (!left) setError(cause instanceof Error ? cause.message : t("hold.failed"));
          } finally {
            if (!left) setChecks((count) => count + 1);
          }
        })(),
      checks === 0 ? 0 : CHECK_EVERY_MS,
    );
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [checks, getToken, id, isLoaded, isSignedIn, t, waiting]);

  if (isLoaded && !isSignedIn)
    return (
      <div className="panel">
        <h1>{t("pay.checking")}</h1>
        <Link className="button" href={`/sign-in?redirect_url=/checkout/${id}`}>
          {t("nav.signIn")}
        </Link>
      </div>
    );
  if (!checkout && error)
    return (
      <div className="panel" role="alert">
        {error}
      </div>
    );
  const target =
    checkout?.bookings.length === 1
      ? `/bookings/${checkout.bookings[0].id}`
      : "/dashboard/bookings";
  if (!checkout || checkout.status === "PENDING") {
    return (
      <article className="panel" role="status">
        <h1>{t("pay.checking")}</h1>
        <p>{t(checks >= 5 ? "pay.slow" : "pay.checkingText")}</p>
        {checkout && checks >= 5 && (
          <Link className="button secondary" href={target}>
            {t("pay.back")}
          </Link>
        )}
      </article>
    );
  }
  const paid = checkout.status === "PAID";
  return (
    <article className="panel" role="status">
      <h1>{t(`pay.${checkout.status}`)}</h1>
      <p>
        {checkout.bookings.map((booking) => booking.title).join(", ")} ·{" "}
        <strong>{formatTaka(lang, checkout.amount)}</strong>
      </p>
      <p>
        {t(
          paid
            ? "pay.PAIDText"
            : checkout.status === "REFUND_DUE"
              ? "pay.REFUND_DUEText"
              : "pay.retryText",
        )}
      </p>
      <Link className="button" href={target}>
        {t(paid ? "pay.open" : "pay.back")}
      </Link>
    </article>
  );
}
