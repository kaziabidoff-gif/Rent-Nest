"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ensureApiUser } from "../../lib/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Availability = { available: boolean; totalPrice?: string; currency?: string; reason?: string };

function dhakaInputValue(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function parseDhakaInput(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const parts = [year, month, day, hour, minute].map(Number);
  const [numericYear, numericMonth, numericDay, numericHour, numericMinute] = parts;
  const daysInMonth = new Date(Date.UTC(numericYear, numericMonth, 0)).getUTCDate();
  if (numericMonth < 1 || numericMonth > 12 || numericDay < 1 || numericDay > daysInMonth || numericHour > 23 || numericMinute > 59) return null;
  const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 6, Number(minute));
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function BookingActions({ listing }: { listing: { id: string; price: string; durationUnit: string; capacity: number | null } }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [startInput, setStartInput] = useState("");
  const [endInput, setEndInput] = useState("");
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [checking, setChecking] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const startAt = parseDhakaInput(startInput);
    const endAt = parseDhakaInput(endInput);
    setAvailability(null);
    setAvailabilityError("");
    if (!startAt || !endAt || startAt >= endAt) {
      setChecking(false);
      return;
    }
    const currentRequest = ++requestId.current;
    const controller = new AbortController();
    setChecking(true);
    const timer = window.setTimeout(() => {
      void fetch(`${apiUrl}/api/v1/listings/${listing.id}/availability?${new URLSearchParams({ startAt: startAt.toISOString(), endAt: endAt.toISOString() })}`, { signal: controller.signal })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error?.message ?? "Availability could not be checked.");
          if (requestId.current === currentRequest) setAvailability(body.data);
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted && requestId.current === currentRequest) setAvailabilityError(error instanceof Error ? error.message : "Availability could not be checked.");
        })
        .finally(() => { if (requestId.current === currentRequest) setChecking(false); });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [endInput, listing.id, startInput]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSaving(true);
    try {
      const startAt = parseDhakaInput(startInput);
      const endAt = parseDhakaInput(endInput);
      if (!startAt || !endAt || startAt >= endAt) throw new Error("Choose a valid start and end time in Asia/Dhaka.");
      if (!availability?.available) throw new Error(availability?.reason ?? availabilityError ?? "Wait for availability to be checked before requesting these dates.");
      const form = new FormData(event.currentTarget);
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      await ensureApiUser(token);
      const response = await fetch(`${apiUrl}/api/v1/bookings`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ listingId: listing.id, startAt: startAt.toISOString(), endAt: endAt.toISOString(), guestCount: Number(form.get("guestCount")) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not send booking request.");
      setMessage(`Request sent. Total ${body.data.currency} ${body.data.totalPrice}. Reference: ${body.data.bookingReference}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send booking request.");
    } finally {
      setSaving(false);
    }
  }

  if (!isLoaded) return <section className="panel"><p>Loading booking options…</p></section>;
  if (!isSignedIn) return <section className="panel"><h2>Request this booking</h2><p>Sign in to request dates.</p><Link className="button" href={`/sign-in?redirect_url=/listings/${listing.id}`}>Sign in to book</Link></section>;
  return <section className="panel"><div className="eyebrow">Short-term booking</div><h2>BDT {listing.price} <span className="muted">/ {listing.durationUnit.toLowerCase()}</span></h2><p>Provider approval required. Requests expire after 24 hours.</p><p className="muted">Times are shown in Asia/Dhaka (UTC+6).</p><form className="booking-form" onSubmit={submit}><label>Start date and time<input name="startAt" type="datetime-local" value={startInput} onChange={(event) => setStartInput(event.target.value)} min={dhakaInputValue()} required /></label><label>End date and time<input name="endAt" type="datetime-local" value={endInput} onChange={(event) => setEndInput(event.target.value)} min={startInput || dhakaInputValue()} required /></label><label>Guests<input name="guestCount" type="number" min="1" max={listing.capacity ?? undefined} defaultValue="1" required /></label>{checking && <p role="status">Checking availability…</p>}{availability?.available && <p role="status">Estimated total: {availability.currency} {availability.totalPrice}</p>}{availability && !availability.available && <p role="alert">{availability.reason ?? "These dates are not available."}</p>}{availabilityError && <p role="alert">{availabilityError}</p>}<button className="button" disabled={saving || checking || !availability?.available} type="submit">{saving ? "Sending…" : "Request booking"}</button></form>{message && <p role="status">{message} {message.startsWith("Request sent") && <Link href="/bookings">View bookings</Link>}</p>}</section>;
}
