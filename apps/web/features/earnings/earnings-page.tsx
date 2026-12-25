"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/shared/api/client";
import { ErrorState, Skeleton } from "@/shared/ui/states/states";
import { TestModeNote } from "../payments/components/test-mode-note";
import "./earnings.css";

type State = "UPCOMING" | "NOT_CHECKED_IN" | "CHECKED_IN" | "READY" | "PAID_OUT" | "REFUNDED";
type Earnings = {
  commissionRate: number;
  paid: string;
  upcoming: string;
  refunded: string;
  ready: string;
  waiting: string;
  paidOut: string;
  bookings: Array<{
    id: string;
    reference: string;
    title: string;
    startAt: string;
    guestCount: number;
    experience: boolean;
    paid: string;
    refunded: string;
    commission: string;
    hostShare: string;
    state: State;
  }>;
  payouts: Array<{ id: string; amount: string; simulated: boolean; createdAt: string }>;
};

const STATES: Record<State, string> = {
  UPCOMING: "Upcoming",
  NOT_CHECKED_IN: "Not checked in: waits for the guest to confirm",
  CHECKED_IN: "Checked in: ready 24 hours after the end",
  READY: "Ready",
  PAID_OUT: "Withdrawn",
  REFUNDED: "Refunded",
};
const taka = (value: string) =>
  `৳${Number(value).toLocaleString("en", { maximumFractionDigits: 2 })}`;
const day = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });

/** What guests have paid a host, all test money, and a pretend withdrawal of experience earnings. */
export function EarningsPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [data, setData] = useState<Earnings | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const call = useCallback(
    async <T,>(path: string, init?: RequestInit) => {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      return apiRequest<T>(`/api/v1/provider/earnings${path}`, token, init);
    },
    [getToken],
  );
  const load = useCallback(async () => {
    try {
      setData(await call<Earnings>(""));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [call]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates follow the request
    if (isLoaded && isSignedIn) void load();
  }, [isLoaded, isSignedIn, load]);

  async function withdraw() {
    setBusy(true);
    setMessage("");
    try {
      const { amount } = await call<{ amount: string }>("/withdrawals", { method: "POST" });
      setMessage(`${taka(amount)} marked as withdrawn. This is a prototype, so no money was sent.`);
      await load();
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "The withdrawal did not work. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!data) return <Skeleton height={220} />;
  return (
    <div className="earnings">
      <TestModeNote />
      <div className="panel earnings-totals">
        <div>
          <p>Paid by guests (test money)</p>
          <strong>{taka(data.paid)}</strong>
        </div>
        <div>
          <p>Upcoming (test money)</p>
          <strong>{taka(data.upcoming)}</strong>
        </div>
        <div>
          <p>Refunded (test money)</p>
          <strong>{taka(data.refunded)}</strong>
        </div>
      </div>
      <div className="panel earnings-totals">
        <div>
          <p>Ready to withdraw</p>
          <strong>{taka(data.ready)}</strong>
        </div>
        <div>
          <p>Waiting</p>
          <strong>{taka(data.waiting)}</strong>
        </div>
        <div>
          <p>Withdrawn</p>
          <strong>{taka(data.paidOut)}</strong>
        </div>
        <button
          type="button"
          className="button"
          disabled={busy || Number(data.ready) <= 0}
          onClick={() => void withdraw()}
        >
          {busy ? "Withdrawing…" : "Try a withdrawal"}
        </button>
        <p className="earnings-note">
          Test money. Withdrawals cover experiences only, are pretend, and are after the{" "}
          {data.commissionRate}% commission. Payouts for stays and venues are not decided yet.
        </p>
        <p role="status">{message}</p>
      </div>
      {data.bookings.length === 0 ? (
        <div className="panel">
          <p>Paid bookings of your listings will be listed here.</p>
        </div>
      ) : (
        <div className="panel earnings-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Booking</th>
                <th scope="col">Guest paid</th>
                <th scope="col">Commission</th>
                <th scope="col">Your share</th>
              </tr>
            </thead>
            <tbody>
              {data.bookings.map((booking) => (
                <tr key={booking.id}>
                  <th scope="row">
                    {booking.title}
                    <small>
                      {day(booking.startAt)} · {booking.guestCount}{" "}
                      {booking.guestCount === 1 ? "guest" : "guests"}
                      {booking.experience && ` · ${STATES[booking.state]}`}
                    </small>
                  </th>
                  <td>
                    {taka(booking.paid)}
                    {Number(booking.refunded) > 0 && (
                      <small>{taka(booking.refunded)} refunded</small>
                    )}
                  </td>
                  <td>{booking.experience ? taka(booking.commission) : "—"}</td>
                  <td>
                    <strong>{booking.experience ? taka(booking.hostShare) : "—"}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.payouts.length > 0 && (
        <div className="panel">
          <h2>Withdrawals</h2>
          <ul className="earnings-payouts">
            {data.payouts.map((payout) => (
              <li key={payout.id}>
                <span>
                  {day(payout.createdAt)}
                  {payout.simulated && " · pretend"}
                </span>
                <strong>{taka(payout.amount)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
