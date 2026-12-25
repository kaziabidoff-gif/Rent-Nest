"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { PriceLines, type PriceLine } from "./price-lines";
import { AddToCalendar } from "@/features/availability/components/add-to-calendar";
import { Ticket } from "@/features/experiences/components/ticket";
import { PaymentHold } from "@/features/payments/components/payment-hold";
import { MeetingPlace } from "@/features/experiences/components/meeting-place";
import { PaymentFacts } from "@/features/payments/components/payment-facts";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type BookingDetailData = {
  id: string;
  bookingReference: string;
  status: string;
  startAt: string;
  endAt: string;
  guestCount: number;
  totalPrice: string;
  currency: string;
  lines: PriceLine[];
  listing: { id: string; title: string; city: string; area: string | null; listingType: string };
  expiresAt: string | null;
  ticketCode?: string | null;
  checkedInAt: string | null;
  meetingPlace: { address: string; meetingPoint: string } | null;
  payment: { paid: string; refund: string | null; refundSent: boolean } | null;
  customer?: { firstName: string; lastName: string | null };
  cancellations: Array<{
    status: string;
    reason: string | null;
    decisionNote: string | null;
    requestedAt: string;
  }>;
};
function showDate(value: string) {
  return new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) + " · Asia/Dhaka";
}
export function BookingDetail({ id, provider = false }: { id: string; provider?: boolean }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [booking, setBooking] = useState<BookingDetailData | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Sign in again to view this booking.");
        await ensureApiUser(token);
        const response = await fetch(`${apiUrl}/api/v1/bookings/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message ?? "Could not load this booking.");
        if (!cancelled) setBooking(body.data);
      } catch (cause) {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "Could not load this booking.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, id, isLoaded, isSignedIn, version]);
  if (!isLoaded) return <p>Loading booking…</p>;
  if (!isSignedIn)
    return (
      <div className="panel">
        <h2>Sign in required</h2>
        <Link href="/sign-in">Sign in</Link>
      </div>
    );
  if (error)
    return (
      <div className="panel" role="alert">
        {error}
      </div>
    );
  if (!booking) return <div className="panel">Loading booking…</div>;
  const experience = booking.listing.listingType === "EXPERIENCE";
  return (
    <article className="panel">
      <span className="status-pill">{booking.status.replaceAll("_", " ")}</span>
      <h1>{booking.listing.title}</h1>
      <p>
        {booking.listing.area ? `${booking.listing.area}, ` : ""}
        {booking.listing.city}
      </p>
      {provider && booking.customer && (
        <p>
          Customer: {booking.customer.firstName} {booking.customer.lastName ?? ""}
        </p>
      )}
      {!provider && booking.status === "AWAITING_PAYMENT" && booking.expiresAt && (
        <PaymentHold
          seats={experience}
          bookingId={booking.id}
          listingId={booking.listing.id}
          expiresAt={booking.expiresAt}
          amount={booking.totalPrice}
          onChange={() => setVersion((value) => value + 1)}
        />
      )}
      {!provider && booking.ticketCode && (
        <Ticket
          bookingId={booking.id}
          code={booking.ticketCode}
          checkedInAt={booking.checkedInAt}
          endAt={booking.endAt}
          experience={experience}
          onChange={() => setVersion((value) => value + 1)}
        />
      )}
      {booking.meetingPlace && <MeetingPlace place={booking.meetingPlace} />}
      <dl className="booking-detail-grid">
        <div>
          <dt>Booking reference</dt>
          <dd>{booking.bookingReference}</dd>
        </div>
        <div>
          <dt>{experience ? "Starts" : "Check-in"}</dt>
          <dd>{showDate(booking.startAt)}</dd>
        </div>
        <div>
          <dt>{experience ? "Ends" : "Check-out"}</dt>
          <dd>{showDate(booking.endAt)}</dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>{booking.guestCount}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>
            {booking.currency} {booking.totalPrice}
          </dd>
        </div>
      </dl>
      <PriceLines lines={booking.lines} />
      {booking.payment && <PaymentFacts payment={booking.payment} />}
      {booking.cancellations.map((item) => (
        <section key={item.requestedAt}>
          <h2>Cancellation history</h2>
          <p>
            {item.status} · {showDate(item.requestedAt)}
          </p>
          {item.reason && <p>Reason: {item.reason}</p>}
          {item.decisionNote && <p>{item.decisionNote}</p>}
        </section>
      ))}
      <p>
        <Link href={provider ? "/provider/bookings" : "/bookings"}>Back to bookings</Link>
      </p>
      {booking.status === "CONFIRMED" && <AddToCalendar booking={booking} />}
    </article>
  );
}
