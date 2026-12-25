"use client";

import Link from "next/link";
import { AdminState, AdminPanel, Empty, date, Status } from "./admin-operations-parts";
import { useAdminData } from "./use-admin-operations-data";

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
