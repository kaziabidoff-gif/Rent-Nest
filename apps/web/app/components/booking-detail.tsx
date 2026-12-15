"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ensureApiUser } from "../../lib/auth-api";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Detail = { bookingReference: string; status: string; startAt: string; endAt: string; guestCount: number; totalPrice: string; currency: string; listing: { title: string; city: string; area: string | null }; cancellations: Array<{ status: string; reason: string | null; requestedAt: string }> };
export function BookingDetail({ id }: { id: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth(); const [detail, setDetail] = useState<Detail | null>(null); const [error, setError] = useState("");
  useEffect(() => { if (!isLoaded || !isSignedIn) return; void (async () => { try { const token = await getToken(); if (!token) throw new Error("Sign in again to view this booking."); await ensureApiUser(token); const response = await fetch(apiUrl + "/api/v1/bookings/" + id, { headers: { Authorization: "Bearer " + token }, cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error?.message ?? "Could not load this booking."); setDetail(body.data); } catch (e) { setError(e instanceof Error ? e.message : "Could not load this booking."); } })(); }, [getToken, id, isLoaded, isSignedIn]);
  if (!isLoaded) return <p>Loading booking…</p>;
  if (!isSignedIn) return <div className="panel"><h2>Sign in required</h2><Link href="/sign-in">Sign in</Link></div>;
  if (error) return <div className="panel" role="alert">{error}</div>;
  if (!detail) return <div className="panel">Loading booking…</div>;
  return <div className="panel"><div className="eyebrow">{detail.status.replaceAll("_", " ")}</div><h1>{detail.listing.title}</h1><p>{detail.listing.area ? detail.listing.area + ", " : ""}{detail.listing.city}</p><dl><dt>Booking reference</dt><dd>{detail.bookingReference}</dd><dt>Period (Asia/Dhaka)</dt><dd>{new Date(detail.startAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} – {new Date(detail.endAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</dd><dt>Guests</dt><dd>{detail.guestCount}</dd><dt>Total</dt><dd>{detail.currency} {detail.totalPrice}</dd></dl>{detail.cancellations.map((item) => <p key={item.requestedAt}>Cancellation: {item.status.replaceAll("_", " ").toLowerCase()}{item.reason ? " — " + item.reason : ""}</p>)}<Link href="/bookings">Back to bookings</Link></div>;
}
