"use client";

import Link from "next/link";
import { adminApi, formatDate, type ListingReport } from "@/features/admin/admin.api";
import { Feedback, LoadState, StatusBadge } from "@/features/admin/components/admin-ui";
import { useAdminAction, useAdminData } from "@/features/admin/components/use-admin-data";
import { useConfirm } from "@/shared/ui/confirm/confirm-box";

/** Listings that signed-in people reported, with the choice to hide the listing or dismiss. */
export function AdminListingReports() {
  const { data, error, loading, reload } = useAdminData("listing-reports", (token) =>
    adminApi.listingReports(token),
  );
  const action = useAdminAction();
  const confirm = useConfirm();

  async function decide(report: ListingReport, decision: "HIDE" | "DISMISS") {
    const hide = decision === "HIDE";
    const confirmed = await confirm({
      title: hide ? `Hide "${report.listing.title}"?` : "Dismiss this report?",
      message: hide
        ? "It leaves search at once and the owner is told. Existing bookings stay."
        : undefined,
      confirmLabel: hide ? "Hide listing" : "Dismiss",
      danger: hide,
    });
    if (!confirmed) return;
    const done = await action.run(
      (token) => adminApi.decideListingReport(token, report.id, decision),
      hide ? "The listing is hidden." : "The report was dismissed.",
    );
    if (done) reload();
  }

  return (
    <section className="admin-panel">
      <h2>Reported listings</h2>
      <Feedback error={action.error} notice={action.notice} />
      <LoadState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={data?.length === 0}
        emptyText="No open reports."
      >
        {data?.map((report) => (
          <article key={report.id}>
            <h3>
              <Link href={`/admin/listings/${report.listing.id}`}>{report.listing.title}</Link>{" "}
              <StatusBadge value={report.listing.status} />
            </h3>
            <p>{report.reason}</p>
            <p className="admin-sub">
              {report.reporter.email} · {formatDate(report.createdAt)}
            </p>
            <div className="admin-actions">
              <button
                type="button"
                className="button admin-danger"
                disabled={action.pending}
                onClick={() => void decide(report, "HIDE")}
              >
                Hide listing
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={action.pending}
                onClick={() => void decide(report, "DISMISS")}
              >
                Dismiss
              </button>
            </div>
          </article>
        ))}
      </LoadState>
    </section>
  );
}
