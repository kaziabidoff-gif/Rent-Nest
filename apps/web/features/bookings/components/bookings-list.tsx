"use client";
import { useAsk } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Booking = {
  id: string;
  bookingReference: string;
  startAt: string;
  endAt: string;
  guestCount: number;
  totalPrice: string;
  currency: string;
  status: string;
  customer?: { firstName: string; lastName: string | null };
  listing: { id: string; title: string; city: string; area: string | null; listingType: string };
  payment: { paid: string; refund: string | null } | null;
};
function cancelTerms(booking: Booking) {
  return booking.payment
    ? "More than 24 hours before the start you get everything back. Within the last 24 hours, you get 75% back. This was a test payment, so no real money moves."
    : "You have not paid, so there is no fee or refund.";
}
function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}
function displayDate(value: string) {
  return new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) + " · Asia/Dhaka";
}

export function BookingsList({ provider = false }: { provider?: boolean }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [items, setItems] = useState<Booking[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const ask = useAsk();
  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Your session has expired. Sign in again.");
    await ensureApiUser(token);
    const response = await fetch(`${apiUrl}/api/v1/bookings${provider ? "/provider" : ""}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message ?? "Could not load bookings.");
    setItems(body.data);
  }, [getToken, provider]);
  useEffect(() => {
    if (isLoaded && isSignedIn)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
      void load().catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Could not load bookings."),
      );
  }, [isLoaded, isSignedIn, load]);
  async function providerAction(booking: Booking, action: "approve" | "reject") {
    setBusy(booking.id);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(`${apiUrl}/api/v1/bookings/${booking.id}/${action}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not update this booking.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this booking.");
    } finally {
      setBusy("");
    }
  }
  async function cancel(booking: Booking) {
    const reason = await ask({
      title: "Cancel this booking?",
      message: cancelTerms(booking),
      label: "Reason (optional)",
      confirmLabel: "Cancel booking",
      cancelLabel: "Keep booking",
      danger: true,
    });
    if (reason === null) return;
    setBusy(booking.id);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(`${apiUrl}/api/v1/bookings/${booking.id}/cancellations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not cancel this booking.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not cancel this booking.");
    } finally {
      setBusy("");
    }
  }
  async function cancelAsHost(booking: Booking) {
    const reason = await ask({
      title: "Cancel this booking?",
      message: "The guest gets everything back.",
      label: "Tell the guest why",
      required: true,
      confirmLabel: "Cancel booking",
      cancelLabel: "Keep booking",
      danger: true,
    });
    if (!reason) return;
    setBusy(booking.id);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(`${apiUrl}/api/v1/bookings/${booking.id}/host-cancellation`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not cancel this booking.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not cancel this booking.");
    } finally {
      setBusy("");
    }
  }
  if (!isLoaded) return <p>Loading account…</p>;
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
        <h2>{provider ? "No booking requests yet" : "No bookings yet"}</h2>
        <Link href="/listings?type=SHORT_TERM">Explore short-term listings</Link>
      </div>
    );
  return (
    <section className="booking-list">
      {error && <p role="alert">{error}</p>}
      {items.map((booking) => (
        <article className="panel booking-card" key={booking.id}>
          <div>
            <span className="status-pill">{statusLabel(booking.status)}</span>
            <h2>
              <Link href={`${provider ? "/provider" : ""}/bookings/${booking.id}`}>
                {booking.listing.title}
              </Link>
            </h2>
            <p>
              {booking.listing.area ? `${booking.listing.area}, ` : ""}
              {booking.listing.city}
            </p>
            {provider && booking.customer && (
              <p>
                Customer: {booking.customer.firstName} {booking.customer.lastName ?? ""}
              </p>
            )}
            <p>
              {displayDate(booking.startAt)} – {displayDate(booking.endAt)}
            </p>
            <p>
              {booking.guestCount} guests · {booking.currency} {booking.totalPrice} · Ref{" "}
              {booking.bookingReference}
            </p>
          </div>
          <div className="booking-buttons">
            {provider && booking.status === "PENDING_PROVIDER" && (
              <>
                <button
                  className="button"
                  disabled={busy === booking.id}
                  onClick={() => void providerAction(booking, "approve")}
                >
                  Accept
                </button>
                <button
                  className="button secondary"
                  disabled={busy === booking.id}
                  onClick={() => void providerAction(booking, "reject")}
                >
                  Reject
                </button>
              </>
            )}
            {!provider && booking.status === "AWAITING_PAYMENT" && (
              <Link className="button" href={`/bookings/${booking.id}`}>
                Pay now
              </Link>
            )}
            {provider &&
              booking.listing.listingType !== "EXPERIENCE" &&
              ["AWAITING_PAYMENT", "CONFIRMED"].includes(booking.status) &&
              new Date(booking.startAt) > new Date() && (
                <button
                  className="button secondary"
                  disabled={busy === booking.id}
                  onClick={() => void cancelAsHost(booking)}
                >
                  Cancel booking
                </button>
              )}
            {!provider &&
              ["PENDING_PROVIDER", "AWAITING_PAYMENT", "CONFIRMED"].includes(booking.status) &&
              new Date(booking.startAt) > new Date() && (
                <button
                  className="button secondary"
                  disabled={busy === booking.id}
                  onClick={() => void cancel(booking)}
                >
                  Cancel booking
                </button>
              )}
          </div>
        </article>
      ))}
    </section>
  );
}
