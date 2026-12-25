"use client";

import { useAsk } from "@/shared/ui/confirm/confirm-box";
import { AdminState, AdminPanel, Empty, money, date, Status } from "./admin-operations-parts";
import { useAdminData } from "./use-admin-operations-data";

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
  const ask = useAsk();
  async function decide(id: string, decision: "APPROVE" | "REJECT") {
    const reason =
      decision === "REJECT"
        ? await ask({
            title: "Reject this?",
            label: "Reason (optional)",
            confirmLabel: "Reject",
            danger: true,
          })
        : "";
    if (reason === null) return;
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
