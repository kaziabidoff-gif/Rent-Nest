"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ensureApiUser } from "../../../shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Availability = { available: boolean; totalPrice?: string; currency?: string; reason?: string };
function dhakaInput(date = new Date()) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map(({ type, value }) => [type, value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; }
function fromDhakaInput(value: string) { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value); if (!m) return null; const [y, mo, d, h, mi] = m.slice(1).map(Number); if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate() || h > 23 || mi > 59) return null; return new Date(Date.UTC(y, mo - 1, d, h - 6, mi)); }

export function BookingActions({ listing }: { listing: { id: string; price: string; durationUnit: "HOUR" | "DAY" | "NIGHT"; capacity: number | null; checkInTime: string | null; checkOutTime: string | null } }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [startInput, setStartInput] = useState(""); const [endInput, setEndInput] = useState(""); const [guestCount, setGuestCount] = useState(1);
  const [availability, setAvailability] = useState<Availability | null>(null); const [checking, setChecking] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [success, setSuccess] = useState(""); const requestId = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
    const startAt = fromDhakaInput(startInput); const endAt = fromDhakaInput(endInput); setAvailability(null); setError("");
    if (!startAt || !endAt || startAt >= endAt) { setChecking(false); return; }
    const current = ++requestId.current; const controller = new AbortController(); setChecking(true);
    const timer = window.setTimeout(() => { void fetch(`${apiUrl}/api/v1/listings/${listing.id}/availability?${new URLSearchParams({ startAt: startAt.toISOString(), endAt: endAt.toISOString() })}`, { signal: controller.signal }).then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error?.message ?? "Availability could not be checked."); if (requestId.current === current) setAvailability(body.data); }).catch((cause) => { if (!controller.signal.aborted && requestId.current === current) setError(cause instanceof Error ? cause.message : "Availability could not be checked."); }).finally(() => { if (requestId.current === current) setChecking(false); }); }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [endInput, listing.id, startInput]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const startAt = fromDhakaInput(startInput); const endAt = fromDhakaInput(endInput); setError(""); setSuccess("");
    if (!startAt || !endAt || startAt >= endAt) { setError("Choose a valid check-in and check-out period."); return; }
    if (!availability?.available) { setError(availability?.reason ?? "Wait for availability to be checked."); return; }
    setSaving(true);
    try { const token = await getToken(); if (!token) throw new Error("Your session has expired. Sign in again."); await ensureApiUser(token); const response = await fetch(`${apiUrl}/api/v1/bookings`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ listingId: listing.id, startAt: startAt.toISOString(), endAt: endAt.toISOString(), guestCount }) }); const body = await response.json(); if (!response.ok) throw new Error(body.error?.message ?? "Could not send this booking request."); setSuccess(`Request sent. Reference ${body.data.bookingReference} · ${body.data.currency} ${body.data.totalPrice}.`); setStartInput(""); setEndInput(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not send this booking request."); }
    finally { setSaving(false); }
  }

  if (!isLoaded) return <p>Loading booking options…</p>;
  if (!isSignedIn) return <div><p>Sign in to request this stay.</p><Link className="button" href={`/sign-in?redirect_url=/listings/${listing.id}`}>Sign in to book</Link></div>;
  const unit = listing.durationUnit === "HOUR" ? "hour" : listing.durationUnit === "NIGHT" ? "night" : "day";
  return <section><div className="eyebrow">Short-term rental</div><h2>BDT {listing.price} <span className="muted">/ {unit}</span></h2><p>Provider approval required. Requests expire after 24 hours. Times use Asia/Dhaka (UTC+6).</p>{(listing.checkInTime || listing.checkOutTime) && <p className="muted">Listing check-in: {listing.checkInTime ? new Date(listing.checkInTime).toLocaleTimeString("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }) : "any time"} · check-out: {listing.checkOutTime ? new Date(listing.checkOutTime).toLocaleTimeString("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }) : "any time"}</p>}<form className="booking-form" onSubmit={submit}><label>Check-in<input type="datetime-local" min={dhakaInput()} value={startInput} onChange={(event) => setStartInput(event.target.value)} required /></label><label>Check-out<input type="datetime-local" min={startInput || dhakaInput()} value={endInput} onChange={(event) => setEndInput(event.target.value)} required /></label><label>Guests<input type="number" min="1" max={listing.capacity ?? undefined} value={guestCount} onChange={(event) => setGuestCount(Number(event.target.value))} required /></label>{checking && <p role="status">Checking availability…</p>}{availability?.available && <p role="status">Estimated total: {availability.currency} {availability.totalPrice}</p>}{availability && !availability.available && <p role="alert">{availability.reason ?? "These dates are unavailable."}</p>}{error && <p role="alert">{error}</p>}<button className="button" type="submit" disabled={saving || checking || !availability?.available}>{saving ? "Sending…" : "Request booking"}</button></form>{success && <p role="status">{success} <Link href="/bookings">View my bookings</Link></p>}</section>;
}
