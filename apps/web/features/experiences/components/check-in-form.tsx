"use client";

import { useAuth } from "@clerk/nextjs";
import { useState, type FormEvent } from "react";
import { seatsApi, type CheckIn } from "../experiences.api";

const show = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  });

/** The host types a guest's ticket code and gets one clear answer. */
export function CheckInForm({ onLetIn }: { onLetIn: () => void }) {
  const { getToken } = useAuth();
  const [code, setCode] = useState("");
  const [answer, setAnswer] = useState<CheckIn | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const value = await seatsApi.checkIn(token, code);
      setAnswer(value);
      if (value.result === "LET_IN") {
        setCode("");
        onLetIn();
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "The code could not be checked. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel check-in">
      <h2>
        <label htmlFor="ticket-code">Check a guest in</label>
      </h2>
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
        <button type="submit" className="button" disabled={busy}>
          {busy ? "Checking…" : "Check in"}
        </button>
      </form>
      <div role="status">{answer && <Answer answer={answer} />}</div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted">Check-in opens one hour before the start and closes at the end.</p>
    </section>
  );
}

function Answer({ answer }: { answer: CheckIn }) {
  if (answer.result === "NOT_VALID")
    return (
      <div className="check-in-answer">
        <strong>Not valid</strong>This code is unknown, cancelled, or not for one of your
        experiences.
      </div>
    );
  if (answer.result === "WRONG_SESSION")
    return (
      <div className="check-in-answer">
        <strong>Not for now</strong>
        {answer.title} starts {show(answer.startAt)}.
      </div>
    );
  const { guest } = answer;
  const details = (
    <>
      {guest.name}, {guest.guestCount} {guest.guestCount === 1 ? "seat" : "seats"}
      {guest.extras.length > 0 && `, with ${guest.extras.join(", ")}`}. {answer.title}.
    </>
  );
  return answer.result === "LET_IN" ? (
    <div className="check-in-answer is-good">
      <strong>Let in</strong>
      {details}
    </div>
  ) : (
    <div className="check-in-answer">
      <strong>Already used</strong>Checked in {show(answer.checkedInAt)}. {details}
    </div>
  );
}
