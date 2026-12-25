"use client";

import { useAuth } from "@clerk/nextjs";
import { useState, type FormEvent } from "react";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { seatsApi, type CheckIn } from "../experiences.api";
import { TicketScanner } from "./ticket-scanner";
import "../experiences.css";

/** The host scans or types a guest's ticket code and gets one clear answer. */
export function CheckInForm({ onLetIn }: { onLetIn: () => void }) {
  const { t } = useT();
  const { getToken } = useAuth();
  const [code, setCode] = useState("");
  const [answer, setAnswer] = useState<CheckIn | null>(null);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function check(ticketCode: string) {
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      const value = await seatsApi.checkIn(token, ticketCode);
      setAnswer(value);
      if (value.result === "LET_IN") {
        setCode("");
        onLetIn();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("checkin.failed"));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void check(code);
  }

  return (
    <section className="panel check-in">
      <h2>
        <label htmlFor="ticket-code">{t("checkin.title")}</label>
      </h2>
      <button type="button" className="button" disabled={busy} onClick={() => setScanning(true)}>
        {t("checkin.scan")}
      </button>
      <form className="check-in-row" onSubmit={submit}>
        <input
          id="ticket-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="ABCD-EFGH"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          required
        />
        <button type="submit" className="button secondary" disabled={busy}>
          {t(busy ? "checkin.checking" : "checkin.submit")}
        </button>
      </form>
      {scanning && (
        <TicketScanner
          onClose={() => setScanning(false)}
          onCode={(text) => {
            setScanning(false);
            void check(text);
          }}
        />
      )}
      <div role="status">{answer && <Answer answer={answer} />}</div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted">{t("checkin.hint")}</p>
    </section>
  );
}

function Answer({ answer }: { answer: CheckIn }) {
  const { t, lang } = useT();
  const show = (value: string) =>
    new Date(value).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
  if (answer.result === "NOT_VALID")
    return (
      <div className="check-in-answer">
        <strong>{t("checkin.notValid")}</strong>
        {t("checkin.notValidText")}
      </div>
    );
  if (answer.result === "WRONG_SESSION")
    return (
      <div className="check-in-answer">
        <strong>{t("checkin.notNow")}</strong>
        {t("checkin.starts", { title: answer.title, time: show(answer.startAt) })}
      </div>
    );
  const { guest } = answer;
  const details = [
    t(guest.guestCount === 1 ? "checkin.guest" : "checkin.guests", {
      name: guest.name,
      n: formatNumber(lang, guest.guestCount),
    }),
    guest.extras.length > 0 ? t("checkin.with", { extras: guest.extras.join(", ") }) : "",
    `${answer.title}.`,
  ]
    .filter(Boolean)
    .join(" ");
  return answer.result === "LET_IN" ? (
    <div className="check-in-answer is-good">
      <strong>{t("checkin.letIn")}</strong>
      {details}
    </div>
  ) : (
    <div className="check-in-answer">
      <strong>{t("checkin.used")}</strong>
      {t("checkin.usedAt", { time: show(answer.checkedInAt) })} {details}
    </div>
  );
}
