"use client";

import Link from "next/link";
import { useAsk } from "@/shared/ui/confirm/confirm-box";
import { Button } from "@/shared/ui/button/button";
import { adminApi, fullName, type AdminListingSummary } from "../admin.api";
import { Feedback, LoadState } from "./admin-ui";
import { announceAdminChange } from "./use-admin-counts";
import { useAdminAction, useAdminData } from "./use-admin-data";
import "./admin-waiting.css";

const CHECKS: Record<AdminListingSummary["check"], [string, string]> = {
  PAYMENT: ["Asks for money outside the app", "The text asks for payment to be sent directly."],
  CONTACT: ["Had contact details", "A phone number, email or link was hidden from the text."],
  FEW_PHOTOS: ["Few photos", "Guests would see fewer than three."],
  NO_MAP_POINT: ["No map point", "It cannot be shown on the map."],
  FINE: ["Looks fine", "Map point set."],
};
const KINDS = { LONG_TERM: "Rent", SHORT_TERM: "Stay or venue", EXPERIENCE: "Experience" } as const;

function photos(count: number) {
  return `${count} ${count === 1 ? "photo" : "photos"}.`;
}

export function AdminWaiting() {
  const listings = useAdminData("waiting-listings", (token) =>
    adminApi.listings(token, { status: "PENDING_REVIEW" }),
  );
  const changes = useAdminData("waiting-changes", (token) =>
    adminApi.listings(token, { changes: "true" }),
  );
  const action = useAdminAction();
  const ask = useAsk();
  const rows = listings.data?.data ?? [];

  async function decide(listing: AdminListingSummary, decision: "APPROVED" | "REJECTED") {
    let reason: string | null = null;
    if (decision === "REJECTED") {
      reason = await ask({
        title: `Reject ${listing.title}?`,
        label: "Tell the host why",
        required: true,
        confirmLabel: "Reject",
      });
      if (!reason) return;
    }
    const done = decision === "APPROVED" ? "Approved." : "Rejected.";
    await action.run((token) => adminApi.decideListing(token, listing.id, decision, reason), done);
    listings.reload();
    announceAdminChange();
  }

  return (
    <>
      <h1 className="admin-title">Waiting for review</h1>
      <p className="admin-note">The app checks each listing first. A person decides.</p>
      <Feedback error={action.error} notice={action.notice} />
      <LoadState
        loading={listings.loading}
        error={listings.error}
        onRetry={listings.reload}
        empty={!rows.length}
        emptyText="Nothing is waiting for review."
      >
        <table className="admin-waiting">
          <thead>
            <tr>
              <th>Listing</th>
              <th>What to look at</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((listing) => {
              const [flag, why] = CHECKS[listing.check];
              return (
                <tr key={listing.id}>
                  <td>
                    <Link href={`/admin/listings/${listing.id}`}>{listing.title}</Link>
                    <span>
                      {KINDS[listing.listingType]} by {fullName(listing.provider.user)}
                    </span>
                  </td>
                  <td>
                    <b className={listing.check === "FINE" ? "is-fine" : "is-flag"}>{flag}</b>
                    <span>
                      {photos(listing._count.media)} {why}
                    </span>
                  </td>
                  <td>
                    <div className="admin-decide">
                      <Button
                        variant="secondary"
                        disabled={action.pending}
                        onClick={() => void decide(listing, "REJECTED")}
                      >
                        Reject
                      </Button>
                      <Button
                        disabled={action.pending}
                        onClick={() => void decide(listing, "APPROVED")}
                      >
                        Approve
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </LoadState>
      {!!changes.data?.data.length && (
        <p className="admin-changes">
          <Link href="/admin/listings?status=CHANGES">
            Changes to live listings waiting: {changes.data.data.length}
          </Link>
        </p>
      )}
    </>
  );
}
