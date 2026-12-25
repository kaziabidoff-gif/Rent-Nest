"use client";

import { MessageGuests } from "@/features/messages/components/message-guests";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ErrorState, Skeleton } from "@/shared/ui/states/states";
import { seatsApi, type HostSession } from "../experiences.api";
import { CheckInForm } from "./check-in-form";
import "../experiences.css";

const when = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Dhaka",
});

/** The host's coming sessions: who is confirmed, how full each one is, and a way to call one off. */
export function HostSessions() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [sessions, setSessions] = useState<HostSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) throw new Error("Signed out");
      setSessions(await seatsApi.hostSessions(token));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [getToken]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates follow the request
    if (isLoaded && isSignedIn) void load();
  }, [isLoaded, isSignedIn, load]);

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!sessions) return <Skeleton height={160} />;
  if (!sessions.length)
    return (
      <div className="panel">
        <h2>Nobody has booked yet</h2>
        <p className="muted">Sessions show up here as soon as the first guest holds a seat.</p>
        <Link className="button secondary" href="/host/experiences">
          Back to your experiences
        </Link>
      </div>
    );
  return (
    <>
      <CheckInForm onLetIn={() => void load()} />
      <ul className="host-sessions">
        {sessions.map((session) => (
          <SessionCard key={session.id} session={session} onChange={() => void load()} />
        ))}
      </ul>
    </>
  );
}

export function SessionCard({ session, onChange }: { session: HostSession; onChange: () => void }) {
  const { getToken } = useAuth();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      await seatsApi.cancelSession(token, session.id, reason.trim());
      onChange();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The session could not be cancelled. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <li className={`panel host-session${session.cancelled ? " is-cancelled" : ""}`}>
      <div className="host-session-head">
        <div>
          <h2>{session.listing.title}</h2>
          <p>
            <time dateTime={session.startAt}>{when.format(new Date(session.startAt))}</time>
          </p>
        </div>
        {session.cancelled ? (
          <span className="status-pill">Called off</span>
        ) : (
          <p className="host-session-count">
            <strong>{session.confirmedSeats}</strong> of {session.capacity} seats
            {session.heldSeats > 0 && <small>{session.heldSeats} more on hold</small>}
          </p>
        )}
      </div>
      {session.guests.length > 0 && (
        <ul className="guest-rows">
          {session.guests.map((guest) => (
            <li key={guest.bookingId}>
              <span>{guest.name}</span>
              <span>
                {guest.guestCount} {guest.guestCount === 1 ? "seat" : "seats"}
              </span>
              <small>{guest.checkedInAt ? "✓ Checked in" : guest.reference}</small>
            </li>
          ))}
        </ul>
      )}
      {!session.cancelled && session.confirmedSeats > 0 && <MessageGuests sessionId={session.id} />}
      {!session.cancelled && !asking && new Date(session.startAt) > new Date() && (
        <button type="button" className="link-button" onClick={() => setAsking(true)}>
          Call off this session
        </button>
      )}
      {asking && !session.cancelled && (
        <form className="host-session-cancel" onSubmit={cancel}>
          <label htmlFor={`reason-${session.id}`}>Why? Every guest will see this.</label>
          <input
            id={`reason-${session.id}`}
            required
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Heavy rain is forecast"
          />
          <div className="form-actions">
            <button type="submit" className="button" disabled={busy}>
              {busy ? "Calling off…" : "Call it off"}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              Keep the session
            </button>
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </li>
  );
}
