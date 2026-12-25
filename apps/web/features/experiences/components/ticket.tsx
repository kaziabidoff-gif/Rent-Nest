"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { seatsApi } from "../experiences.api";
import { TicketQr } from "./ticket-qr";
import "../experiences.css";
import "@/features/payments/payments.css";

type Props = {
  bookingId: string;
  code: string;
  checkedInAt: string | null;
  endAt: string;
  /** Only an experience asks "how did it go" once it has ended. */
  experience: boolean;
  onChange: () => void;
};

/** The guest's ticket before and during the visit, and an experience's "all good" tick after it. */
export function Ticket({ bookingId, code, checkedInAt, endAt, experience, onChange }: Props) {
  const { t } = useT();
  const { getToken } = useAuth();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const check = () => setOver(new Date(endAt).getTime() <= Date.now());
    const first = setTimeout(check, 0);
    const timer = setInterval(check, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [endAt]);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      await seatsApi.complete(token, bookingId);
      onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("hold.failed"));
    } finally {
      setBusy(false);
    }
  }

  if (over && !experience) return null;
  if (over) {
    return (
      <section className="booking-box">
        <h2>{t("ticket.after")}</h2>
        <p className="booking-box-note">{t("ticket.afterText")}</p>
        <button type="button" className="button" disabled={busy} onClick={() => void confirm()}>
          {t(busy ? "ticket.saving" : "ticket.good")}
        </button>
        {error && (
          <p role="alert" className="avail-error">
            {error}
          </p>
        )}
      </section>
    );
  }
  return (
    <section className="booking-box">
      <h2>{t(checkedInAt ? "ticket.in" : "ticket.title")}</h2>
      {!checkedInAt && (
        <>
          <TicketQr code={code} label={t("ticket.qr")} />
          <p className="ticket-code">
            {code.slice(0, 4)}-{code.slice(4)}
          </p>
          <p className="booking-box-note">{t("ticket.show")}</p>
        </>
      )}
    </section>
  );
}
