"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { apiRequest as sharedRequest } from "../../shared/api/client";
import "./admin-operations.css";
import { TestModeNote } from "../payments/components/test-mode-note";

async function apiRequest<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  return sharedRequest<T>(`/api/v1/admin${path}`, token, init);
}

function useAdminData<T>(path: string) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const request = useCallback(
    async (requestPath: string, init?: RequestInit) => {
      const token = await getToken();
      if (!token) throw new Error("Sign in with an administrator account.");
      return apiRequest<T>(token, requestPath, init);
    },
    [getToken],
  );
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let live = true;
    void (async () => {
      setBusy(true);
      setError("");
      try {
        const value = await request(path);
        if (live) setData(value);
      } catch (cause) {
        if (live) setError(cause instanceof Error ? cause.message : "Could not load admin data.");
      } finally {
        if (live) setBusy(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [isLoaded, isSignedIn, path, request, version]);
  return {
    data,
    error,
    busy,
    signedIn: isLoaded && isSignedIn,
    authLoaded: isLoaded,
    request,
    reload,
    setError,
  };
}

function AdminState({
  authLoaded,
  signedIn,
  busy,
  error,
  children,
}: {
  authLoaded: boolean;
  signedIn: boolean;
  busy: boolean;
  error: string;
  children: ReactNode;
}) {
  if (!authLoaded)
    return (
      <p role="status" className="aops-message">
        Checking sign-in…
      </p>
    );
  if (!signedIn)
    return <p className="aops-message">Sign in with an administrator account to continue.</p>;
  return (
    <>
      {error && (
        <p role="alert" className="aops-alert">
          {error}
        </p>
      )}
      {busy && !children ? <p role="status">Loading admin data…</p> : children}
    </>
  );
}

function AdminPanel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="aops-panel">
      <div className="aops-panel-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Empty({ children = "No records found." }: { children?: string }) {
  return <p className="aops-empty">{children}</p>;
}
function money(amount: string | number, currency = "BDT") {
  return `${currency} ${Number(amount).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
}
function date(value: string | Date) {
  return new Date(value).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" });
}
function Status({ children }: { children: string }) {
  return <span className="aops-status">{children.replaceAll("_", " ").toLowerCase()}</span>;
}

type BookingData = {
  bookings: Array<{
    id: string;
    bookingReference: string;
    listing: { title: string };
    customer: { name: string; email: string };
    status: string;
    startAt: string;
    endAt: string;
    totalPrice: string;
    currency: string;
    payments: Array<{ status: string; amount: string }>;
  }>;
  payments: Array<{
    id: string;
    amount: string;
    currency: string;
    status: string;
    paymentMethod: string;
    paymentType: string;
    createdAt: string;
    paidAt: string | null;
    customer: { name: string; email: string };
    booking: { bookingReference: string; listing: { title: string } } | null;
    rentalAgreement: { listing: { title: string } } | null;
    refunds: Array<{ status: string; amount: string }>;
  }>;
};
export function AdminBookings() {
  const { data, ...state } = useAdminData<BookingData>("/bookings");
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {data && (
        <div className="aops-stack">
          <p className="aops-hint">
            Oversight only. Booking and payment state changes must come from the booking workflow or
            verified payment processor.
          </p>
          <TestModeNote />
          <AdminPanel title="Bookings">
            {data.bookings.length ? (
              <div className="aops-table-wrap">
                <table className="aops-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Listing</th>
                      <th>Customer</th>
                      <th>Dates</th>
                      <th>Status</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bookings.map((booking) => (
                      <tr key={booking.id}>
                        <td>{booking.bookingReference}</td>
                        <td>{booking.listing.title}</td>
                        <td>
                          {booking.customer.name}
                          <small>{booking.customer.email}</small>
                        </td>
                        <td>
                          {date(booking.startAt)} – {date(booking.endAt)}
                        </td>
                        <td>
                          <Status>{booking.status}</Status>
                        </td>
                        <td>{money(booking.totalPrice, booking.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty />
            )}
          </AdminPanel>
          <AdminPanel title="Payments">
            {data.payments.length ? (
              <div className="aops-table-wrap">
                <table className="aops-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Booking / listing</th>
                      <th>Type / method</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th>Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          {payment.customer.name}
                          <small>{payment.customer.email}</small>
                        </td>
                        <td>
                          {payment.booking?.bookingReference ??
                            payment.rentalAgreement?.listing.title ??
                            "—"}
                          <small>{payment.booking?.listing.title}</small>
                        </td>
                        <td>
                          {payment.paymentType} / {payment.paymentMethod}
                        </td>
                        <td>
                          <Status>{payment.status}</Status>
                          {payment.refunds.map((refund, index) => (
                            <small key={index}>
                              Refund {refund.status}: {money(refund.amount, payment.currency)}
                            </small>
                          ))}
                        </td>
                        <td>{money(payment.amount, payment.currency)}</td>
                        <td>{payment.paidAt ? date(payment.paidAt) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty />
            )}
          </AdminPanel>
        </div>
      )}
    </AdminState>
  );
}

type ReportsData = {
  reviewReports: Array<{
    id: string;
    reason: string;
    status: string;
    createdAt: string;
    review: {
      id: string;
      rating: number;
      comment: string | null;
      moderationStatus: string;
      listing: { title: string };
      reviewer: { email: string };
    };
    reporter: { email: string };
  }>;
  cancellations: Array<{
    id: string;
    reason: string | null;
    status: string;
    requestedAt: string;
    booking: {
      bookingReference: string;
      status: string;
      listing: { title: string };
      customer: { email: string };
    };
    requester: { email: string };
  }>;
};
export function AdminReports() {
  const state = useAdminData<ReportsData>("/reports");
  async function decide(id: string, decision: "RESOLVED" | "DISMISSED") {
    if (!window.confirm(decision === "RESOLVED" ? "Resolve this report?" : "Dismiss this report?"))
      return;
    try {
      await state.request(`/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      state.reload();
    } catch (error) {
      state.setError(error instanceof Error ? error.message : "Could not update report.");
    }
  }
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {state.data && (
        <div className="aops-stack">
          <AdminPanel title="Customer review reports">
            {state.data.reviewReports.length ? (
              state.data.reviewReports.map((report) => (
                <article className="aops-record" key={report.id}>
                  <div className="aops-record-head">
                    <strong>
                      {report.review.listing.title} · {report.review.rating}/5
                    </strong>
                    <Status>{report.review.moderationStatus}</Status>
                  </div>
                  <p>{report.review.comment || "No written comment."}</p>
                  <p>
                    <b>Report:</b> {report.reason}
                  </p>
                  <small>
                    Submitted by {report.reporter.email} against review by{" "}
                    {report.review.reviewer.email} · {date(report.createdAt)}
                  </small>
                  <div className="aops-actions">
                    <button
                      className="button"
                      type="button"
                      onClick={() => void decide(report.id, "RESOLVED")}
                    >
                      Resolve
                    </button>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => void decide(report.id, "DISMISSED")}
                    >
                      Dismiss
                    </button>
                    <Link className="button secondary" href="/admin/reviews">
                      Review moderation
                    </Link>
                  </div>
                </article>
              ))
            ) : (
              <Empty />
            )}
          </AdminPanel>
          <AdminPanel title="Booking cancellation requests">
            {state.data.cancellations.length ? (
              state.data.cancellations.map((cancellation) => (
                <article className="aops-record" key={cancellation.id}>
                  <div className="aops-record-head">
                    <strong>
                      {cancellation.booking.bookingReference} · {cancellation.booking.listing.title}
                    </strong>
                    <Status>{cancellation.status}</Status>
                  </div>
                  <p>{cancellation.reason || "No reason supplied."}</p>
                  <small>
                    Requested by {cancellation.requester.email} · {date(cancellation.requestedAt)}
                  </small>
                  <p className="aops-hint">
                    Cancellation decisions are handled by the booking workflow and authorized
                    booking participants.
                  </p>
                </article>
              ))
            ) : (
              <Empty />
            )}
          </AdminPanel>
          <p className="aops-hint">
            A separate dispute case system is not part of the current database; this page displays
            available report and cancellation records.
          </p>
        </div>
      )}
    </AdminState>
  );
}

type TaxonomyData = {
  propertyTypes: string[];
  amenities: Array<{ id: string; name: string; listingCount: number }>;
  locations: Array<{ city: string; listingCount: number }>;
};
export function AdminTaxonomy() {
  const state = useAdminData<TaxonomyData>("/taxonomy");
  const [name, setName] = useState("");
  async function add(event: FormEvent) {
    event.preventDefault();
    try {
      await state.request("/amenities", { method: "POST", body: JSON.stringify({ name }) });
      setName("");
      state.reload();
    } catch (error) {
      state.setError(error instanceof Error ? error.message : "Could not add amenity.");
    }
  }
  async function remove(id: string) {
    try {
      await state.request(`/amenities/${id}`, { method: "DELETE" });
      state.reload();
    } catch (error) {
      state.setError(error instanceof Error ? error.message : "Could not remove amenity.");
    }
  }
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {state.data && (
        <div className="aops-grid">
          <AdminPanel title="Listing categories">
            <p className="aops-hint">
              These property categories are code-defined and shared with listing forms.
            </p>
            <ul className="aops-list">
              {state.data.propertyTypes.map((type) => (
                <li key={type}>{type.replaceAll("_", " ").toLowerCase()}</li>
              ))}
            </ul>
          </AdminPanel>
          <AdminPanel
            title="Amenities"
            action={
              <form className="aops-inline-form" onSubmit={(event) => void add(event)}>
                <label className="sr-only" htmlFor="new-amenity">
                  New amenity
                </label>
                <input
                  id="new-amenity"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                  placeholder="Add an amenity"
                />
                <button className="button" type="submit">
                  Add
                </button>
              </form>
            }
          >
            {state.data.amenities.length ? (
              <ul className="aops-list">
                {state.data.amenities.map((item) => (
                  <li key={item.id}>
                    <span>
                      {item.name}
                      <small>{item.listingCount} listings</small>
                    </span>
                    <button
                      className="button secondary"
                      type="button"
                      disabled={item.listingCount > 0}
                      title={
                        item.listingCount ? "Amenity is attached to listings" : "Delete amenity"
                      }
                      onClick={() => void remove(item.id)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No amenities have been configured.</Empty>
            )}
          </AdminPanel>
          <AdminPanel title="Listing locations">
            <p className="aops-hint">
              Locations are collected from listing records. Add or change them by editing a listing.
            </p>
            {state.data.locations.length ? (
              <ul className="aops-list">
                {state.data.locations.map((item) => (
                  <li key={item.city}>
                    {item.city}
                    <small>{item.listingCount} listings</small>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No listing locations yet.</Empty>
            )}
          </AdminPanel>
        </div>
      )}
    </AdminState>
  );
}

type ContentData = {
  pendingListings: Array<{
    id: string;
    title: string;
    description: string;
    type: string;
    propertyType: string;
    city: string;
    area: string | null;
    price: string;
    createdAt: string;
    provider: { name: string; email: string; verificationStatus: string };
    media: Array<{ fileUrl: string | null; mediaType: string }>;
  }>;
  recentModeration: Array<{
    id: string;
    decision: string;
    reason: string | null;
    createdAt: string;
    listing: { title: string };
    admin: { email: string };
  }>;
  aiAudit: Array<{
    id: string;
    status: string;
    outputSummary: string | null;
    inputReference: string | null;
    createdAt: string;
    listing: { id: string; title: string } | null;
  }>;
};
export function AdminContent() {
  const state = useAdminData<ContentData>("/content");
  async function decide(id: string, decision: "APPROVE" | "REJECT") {
    const reason =
      decision === "REJECT" ? (window.prompt("Reason for rejection (optional):") ?? "") : "";
    try {
      await state.request(`/content/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ decision, reason }),
      });
      state.reload();
    } catch (error) {
      state.setError(
        error instanceof Error ? error.message : "Could not save moderation decision.",
      );
    }
  }
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {state.data && (
        <div className="aops-stack">
          <AdminPanel title="Listings awaiting review">
            {state.data.pendingListings.length ? (
              state.data.pendingListings.map((listing) => (
                <article className="aops-record" key={listing.id}>
                  <div className="aops-record-head">
                    <strong>{listing.title}</strong>
                    <Status>{listing.type}</Status>
                  </div>
                  <p>{listing.description}</p>
                  <p>
                    {listing.propertyType.replaceAll("_", " ")} ·{" "}
                    {listing.area ? `${listing.area}, ` : ""}
                    {listing.city} · {money(listing.price)}
                  </p>
                  <small>
                    Provider: {listing.provider.name} ({listing.provider.email}) ·{" "}
                    {listing.provider.verificationStatus} · {date(listing.createdAt)}
                  </small>
                  {listing.media[0]?.fileUrl && (
                    <p>
                      <a href={listing.media[0].fileUrl} target="_blank" rel="noreferrer">
                        View submitted media
                      </a>
                    </p>
                  )}
                  <div className="aops-actions">
                    <button
                      className="button"
                      type="button"
                      onClick={() => void decide(listing.id, "APPROVE")}
                    >
                      Approve and publish
                    </button>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => void decide(listing.id, "REJECT")}
                    >
                      Reject listing
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <Empty>No listings are waiting for review.</Empty>
            )}
          </AdminPanel>
          <AdminPanel title="AI content audit activity">
            {state.data.aiAudit.length ? (
              <div className="aops-table-wrap">
                <table className="aops-table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Listing</th>
                      <th>Summary</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.aiAudit.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <Status>{entry.status}</Status>
                        </td>
                        <td>{entry.listing?.title ?? entry.inputReference ?? "Review audit"}</td>
                        <td>{entry.outputSummary ?? "No summary returned."}</td>
                        <td>{date(entry.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No AI audit activity recorded.</Empty>
            )}
          </AdminPanel>
          <AdminPanel title="Recent listing decisions">
            {state.data.recentModeration.length ? (
              state.data.recentModeration.map((entry) => (
                <p className="aops-hint" key={entry.id}>
                  <b>{entry.listing.title}</b> · {entry.decision} by {entry.admin.email} ·{" "}
                  {date(entry.createdAt)}
                  {entry.reason ? ` · ${entry.reason}` : ""}
                </p>
              ))
            ) : (
              <Empty>No moderation decisions recorded.</Empty>
            )}
          </AdminPanel>
        </div>
      )}
    </AdminState>
  );
}

type SettingsData = {
  application: { name: string; environment: string };
  services: Record<string, string>;
  policies: Record<string, string>;
};
export function AdminSettings() {
  const state = useAdminData<SettingsData>("/settings");
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {state.data && (
        <div className="aops-stack">
          <AdminPanel title="Application status">
            <p>
              <b>{state.data.application.name}</b> · {state.data.application.environment}
            </p>
            <div className="aops-settings-grid">
              {Object.entries(state.data.services).map(([name, status]) => (
                <article key={name}>
                  <strong>{name.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</strong>
                  <p>{status}</p>
                </article>
              ))}
            </div>
          </AdminPanel>
          <AdminPanel title="Active platform policies">
            <dl className="aops-policies">
              {Object.entries(state.data.policies).map(([name, policy]) => (
                <div key={name}>
                  <dt>{name.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt>
                  <dd>{policy}</dd>
                </div>
              ))}
            </dl>
          </AdminPanel>
          <p className="aops-hint">
            This project does not yet store editable platform settings. Secret values are never
            returned to the browser.
          </p>
        </div>
      )}
    </AdminState>
  );
}
