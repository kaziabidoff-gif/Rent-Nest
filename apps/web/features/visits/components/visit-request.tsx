"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { VisitSlotField } from "@/features/availability/components/visit-slot-field";
import { monthOf, todayKey } from "@/features/availability/calendar-math";
import { useListingCalendar } from "@/features/availability/use-listing-calendar";
import { useT } from "@/shared/i18n/provider";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Availability = {
  available: boolean;
  durationMinutes: number;
  timezone: string;
  reason?: string;
};
function parseDhakaInput(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (
    mo < 1 ||
    mo > 12 ||
    d < 1 ||
    d > new Date(Date.UTC(y, mo, 0)).getUTCDate() ||
    h > 23 ||
    mi > 59
  )
    return null;
  return new Date(Date.UTC(y, mo - 1, d, h - 6, mi));
}
export function VisitRequest({ listingId }: { listingId: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [scheduledInput, setScheduledInput] = useState("");
  const [notes, setNotes] = useState("");
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const { t } = useT();
  const { meta } = useListingCalendar(listingId, monthOf(todayKey()));
  const noHours = meta?.openForBooking === false && meta.closedReason === "NO_HOURS";
  useEffect(() => {
    const scheduledAt = parseDhakaInput(scheduledInput);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
    setAvailability(null);
    setError("");
    if (!scheduledAt) {
      setChecking(false);
      return;
    }
    const controller = new AbortController();
    setChecking(true);
    const timer = window.setTimeout(() => {
      void fetch(
        `${apiUrl}/api/v1/visits/availability?${new URLSearchParams({ listingId, scheduledAt: scheduledAt.toISOString() })}`,
        { signal: controller.signal },
      )
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok)
            throw new Error(body.error?.message ?? "Availability could not be checked.");
          setAvailability(body.data);
        })
        .catch((cause) => {
          if (!controller.signal.aborted)
            setError(cause instanceof Error ? cause.message : "Availability could not be checked.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setChecking(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [listingId, scheduledInput]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const scheduledAt = parseDhakaInput(scheduledInput);
    if (!scheduledAt || !availability?.available) {
      setError(availability?.reason ?? "Choose an available future visit time.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      await ensureApiUser(token);
      const response = await fetch(`${apiUrl}/api/v1/visits`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ listingId, scheduledAt: scheduledAt.toISOString(), notes }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not request this visit.");
      setSuccess(
        `Visit request sent for ${new Date(body.data.scheduledAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}. The provider must confirm it.`,
      );
      setScheduledInput("");
      setNotes("");
      setAvailability(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not request this visit.");
    } finally {
      setSaving(false);
    }
  }
  if (noHours)
    return (
      <div>
        <p role="status">{t("visit.noHours")}</p>
        <a className="button secondary" href="#message-owner">
          {t("visit.messageOwner")}
        </a>
      </div>
    );
  if (!isLoaded) return <p>Loading visit scheduler…</p>;
  if (!isSignedIn)
    return (
      <div>
        <p>Sign in to request a property visit.</p>
        <Link className="button secondary" href={`/sign-in?redirect_url=/listings/${listingId}`}>
          Sign in to request a visit
        </Link>
      </div>
    );
  return (
    <form className="inquiry-form" onSubmit={submit}>
      <VisitSlotField listingId={listingId} value={scheduledInput} onChange={setScheduledInput} />
      <label htmlFor="visit-notes">Optional message</label>
      <textarea
        id="visit-notes"
        rows={3}
        maxLength={1000}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
      />
      <small>Visits use one-hour time slots. The provider must confirm your request.</small>
      {checking && <p role="status">Checking schedule…</p>}
      {availability?.available && <p role="status">This one-hour slot is available.</p>}
      {availability && !availability.available && <p role="alert">{availability.reason}</p>}
      {error && <p role="alert">{error}</p>}
      {success && (
        <p role="status">
          {success} <Link href="/visits">View my visits</Link>
        </p>
      )}
      <button
        className="button secondary"
        disabled={saving || checking || !availability?.available}
      >
        {saving ? "Sending…" : "Request a visit"}
      </button>
    </form>
  );
}
