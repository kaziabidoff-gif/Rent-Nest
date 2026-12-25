"use client";
import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Visit = {
  id: string;
  status: string;
  scheduledAt: string;
  proposedAt: string | null;
  notes: string | null;
  /** The street address is only sent once the visit is approved. */
  inquiry: { listing: { title: string; city: string; area: string | null; address?: string } };
  customer: { firstName: string; lastName: string | null };
  events: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    scheduledAt: string;
    proposedAt: string | null;
    message: string | null;
    createdAt: string;
  }>;
};
function dhakaValue(date: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
function toIsoDhaka(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return "";
  const [y, m, d, h, mi] = match.slice(1).map(Number);
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate() || h > 23 || mi > 59)
    return "";
  return new Date(Date.UTC(y, m - 1, d, h - 6, mi)).toISOString();
}
function displayDate(value: string) {
  return new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) + " (Asia/Dhaka)";
}
function statusLabel(status: string) {
  return status === "APPROVED" ? "CONFIRMED" : status.replaceAll("_", " ");
}
export function VisitsList({
  provider = false,
  visitId,
}: {
  provider?: boolean;
  visitId?: string;
}) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const confirm = useConfirm();
  const [items, setItems] = useState<Visit[]>([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState("");
  const [proposed, setProposed] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Sign in again to view visits.");
    await ensureApiUser(token);
    setNow(Date.now());
    const path = visitId
      ? `/api/v1/visits/${visitId}`
      : `/api/v1/visits${provider ? "/provider" : ""}`;
    const response = await fetch(`${apiUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message ?? "Could not load visits.");
    setItems(visitId ? [body.data] : body.data);
  }, [getToken, provider, visitId]);
  useEffect(() => {
    if (isLoaded && isSignedIn)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
      void load().catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Could not load visits."),
      );
  }, [isLoaded, isSignedIn, load]);
  async function action(visit: Visit, endpoint: string, body: Record<string, string> = {}) {
    setBusy(visit.id);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(`${apiUrl}/api/v1/visits${endpoint}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Visit update failed.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Visit update failed.");
    } finally {
      setBusy("");
    }
  }
  async function askToCancel(visit: Visit) {
    const title = "Ask the provider to cancel this visit?";
    if (await confirm({ title, confirmLabel: "Ask to cancel", danger: true }))
      await action(visit, `/${visit.id}/request-cancellation`);
  }

  function scheduleAction(visit: Visit, endpoint: string) {
    const value = toIsoDhaka(proposed[visit.id] ?? "");
    if (!value) {
      setError("Select a valid future time in Asia/Dhaka.");
      return;
    }
    void action(visit, endpoint, { proposedAt: value });
  }
  if (!isLoaded) return <p>Loading visits…</p>;
  if (!isSignedIn)
    return (
      <div className="panel">
        <h2>Sign in required</h2>
        <Link href="/sign-in">Sign in</Link>
      </div>
    );
  if (error && !items.length)
    return (
      <div className="panel" role="alert">
        {error}
      </div>
    );
  if (!items.length)
    return (
      <div className="panel">
        <h2>No visits yet</h2>
        <Link href="/listings?type=LONG_TERM">Explore long-term rentals</Link>
      </div>
    );
  return (
    <div className="visit-list">
      {error && <p role="alert">{error}</p>}
      {items.map((visit) => (
        <article className="panel" key={visit.id}>
          <div className="eyebrow">{statusLabel(visit.status)}</div>
          <h2>
            <Link href={`${provider ? "/provider" : ""}/visits/${visit.id}`}>
              {visit.inquiry.listing.title}
            </Link>
          </h2>
          <p>
            {visit.inquiry.listing.area ? `${visit.inquiry.listing.area}, ` : ""}
            {visit.inquiry.listing.city}
          </p>
          {visit.inquiry.listing.address && <p>Address: {visit.inquiry.listing.address}</p>}
          {provider && (
            <p>
              Customer: {visit.customer.firstName} {visit.customer.lastName ?? ""}
            </p>
          )}
          <p>Requested time: {displayDate(visit.scheduledAt)}</p>
          {visit.proposedAt && (
            <p>
              Proposed alternative: <strong>{displayDate(visit.proposedAt)}</strong>
            </p>
          )}
          {visit.notes && <p>{visit.notes}</p>}
          {visitId && (
            <section className="visit-history">
              <h3>Visit history</h3>
              {visit.events.map((event) => (
                <div key={event.id}>
                  <strong>{statusLabel(event.toStatus)}</strong>
                  <p>
                    {displayDate(event.createdAt)}
                    {event.message ? ` · ${event.message}` : ""}
                  </p>
                </div>
              ))}
            </section>
          )}
          {provider ? (
            <div className="visit-actions">
              {visit.status === "REQUESTED" && (
                <>
                  <button
                    className="button"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/approve`)}
                  >
                    Confirm visit
                  </button>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/reject`)}
                  >
                    Decline
                  </button>
                  <label>
                    Alternative time
                    <input
                      type="datetime-local"
                      value={proposed[visit.id] ?? ""}
                      onChange={(event) =>
                        setProposed({ ...proposed, [visit.id]: event.target.value })
                      }
                    />
                  </label>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => scheduleAction(visit, `/provider/${visit.id}/propose`)}
                  >
                    Propose alternative
                  </button>
                </>
              )}
              {visit.status === "RESCHEDULE_REQUESTED" && (
                <>
                  <button
                    className="button"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/approve`)}
                  >
                    Accept reschedule
                  </button>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/reject`)}
                  >
                    Decline reschedule
                  </button>
                  <label>
                    Alternative time
                    <input
                      type="datetime-local"
                      value={proposed[visit.id] ?? ""}
                      onChange={(event) =>
                        setProposed({ ...proposed, [visit.id]: event.target.value })
                      }
                    />
                  </label>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => scheduleAction(visit, `/provider/${visit.id}/propose`)}
                  >
                    Propose another time
                  </button>
                </>
              )}
              {visit.status === "RESCHEDULE_PROPOSED" && (
                <p>Waiting for the customer to respond to the proposed time.</p>
              )}
              {visit.status === "CANCELLATION_REQUESTED" && (
                <>
                  <button
                    className="button"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/cancellation/approve`)}
                  >
                    Approve cancellation
                  </button>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/cancellation/reject`)}
                  >
                    Decline cancellation
                  </button>
                </>
              )}
              {visit.status === "APPROVED" &&
                new Date(visit.scheduledAt).getTime() + 3600000 <= now && (
                  <button
                    className="button"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/provider/${visit.id}/complete`)}
                  >
                    Mark completed
                  </button>
                )}
            </div>
          ) : (
            <div className="visit-actions">
              {visit.status === "REQUESTED" && (
                <button
                  className="button secondary"
                  disabled={busy === visit.id}
                  onClick={() => void action(visit, `/${visit.id}/request-cancellation`)}
                >
                  Cancel visit request
                </button>
              )}
              {visit.status === "APPROVED" && (
                <>
                  <label>
                    New preferred time
                    <input
                      type="datetime-local"
                      value={proposed[visit.id] ?? ""}
                      onChange={(event) =>
                        setProposed({ ...proposed, [visit.id]: event.target.value })
                      }
                    />
                  </label>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => scheduleAction(visit, `/${visit.id}/request-reschedule`)}
                  >
                    Request reschedule
                  </button>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => void askToCancel(visit)}
                  >
                    Request cancellation
                  </button>
                </>
              )}
              {visit.status === "RESCHEDULE_PROPOSED" && (
                <>
                  <button
                    className="button"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/${visit.id}/accept-proposal`)}
                  >
                    Accept alternative
                  </button>
                  <button
                    className="button secondary"
                    disabled={busy === visit.id}
                    onClick={() => void action(visit, `/${visit.id}/reject-proposal`)}
                  >
                    Keep current time
                  </button>
                </>
              )}
              {visit.status === "RESCHEDULE_REQUESTED" && (
                <p>Waiting for provider response to your reschedule request.</p>
              )}
              {visit.status === "CANCELLATION_REQUESTED" && (
                <p>Waiting for provider response to your cancellation request.</p>
              )}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
