"use client";

import Link from "next/link";
import { use, useState, type FormEvent } from "react";
import { ListingGallery } from "@/features/media/components/listing-gallery";
import { ListingChangePanel } from "@/features/admin/components/listing-change-panel";
import {
  adminApi,
  formatDate,
  fullName,
  type ModerationDecision,
} from "@/features/admin/admin.api";
import { formatMoney, LISTING_TYPE_LABELS, priceSuffix } from "@/features/listings/listing-format";
import { ExperienceDetailsView } from "@/features/experiences/components/experience-details-view";
import { Feedback, LoadState, PageHead, StatusBadge } from "@/features/admin/components/admin-ui";
import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAdminAction, useAdminData } from "@/features/admin/components/use-admin-data";

const DECISIONS: Array<[ModerationDecision, string, string]> = [
  ["APPROVED", "Approve and publish", "The listing goes live in search and on the map."],
  ["REJECTED", "Reject", "The provider sees your reason and can edit and resubmit."],
  ["FLAGGED", "Flag for re-review", "Hides a live listing again until it is reviewed."],
];

export default function AdminListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, loading, reload } = useAdminData(`listing:${id}`, (token) =>
    adminApi.listing(token, id),
  );
  const action = useAdminAction();
  const confirm = useConfirm();
  const [decision, setDecision] = useState<ModerationDecision>("APPROVED");
  const [reason, setReason] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (decision !== "APPROVED" && !reason.trim()) {
      action.setError("Give a reason so the provider knows what to change.");
      return;
    }
    if (
      decision !== "APPROVED" &&
      !(await confirm({
        title: `${decision === "REJECTED" ? "Reject" : "Flag"} this listing?`,
        message: "The provider will be notified with this reason:",
        detail: reason.trim(),
        confirmLabel: decision === "REJECTED" ? "Reject listing" : "Flag listing",
        danger: true,
      }))
    )
      return;
    const done = await action.run(
      (token) => adminApi.decideListing(token, id, decision, reason.trim() || null),
      decision === "APPROVED"
        ? "Listing approved and published."
        : "Decision saved and the provider was notified.",
    );
    if (done) {
      setReason("");
      reload();
    }
  }

  const listing = data?.listing;
  return (
    <>
      <PageHead eyebrow="Listing review" title={listing?.title ?? "Listing"}>
        <Link className="button secondary" href="/admin/listings">
          Back to listings
        </Link>
      </PageHead>
      <LoadState loading={loading} error={error} onRetry={reload}>
        {listing && data && (
          <div className="admin-detail">
            <div className="admin-detail-main">
              <ListingChangePanel listing={listing} onDone={reload} />
              <section className="admin-panel">
                <div className="admin-panel-head">
                  <StatusBadge value={listing.status} />
                  {listing.status === "PUBLISHED" && (
                    <Link href={`/listings/${listing.id}`} target="_blank">
                      Open public page ↗
                    </Link>
                  )}
                </div>
                {listing.media.length ? (
                  <ListingGallery
                    media={listing.media.filter((item) => !item.isPending)}
                    title={listing.title}
                  />
                ) : (
                  <p className="admin-state">No photos or videos uploaded.</p>
                )}
              </section>
              <section className="admin-panel">
                <h2>Details</h2>
                <dl className="admin-facts">
                  <div>
                    <dt>Price</dt>
                    <dd>
                      {formatMoney(listing.price)}
                      {priceSuffix(listing)}
                    </dd>
                  </div>
                  <div>
                    <dt>Type</dt>
                    <dd>
                      {LISTING_TYPE_LABELS[listing.listingType]} ·{" "}
                      {listing.propertyType.toLowerCase()}
                    </dd>
                  </div>
                  <div>
                    <dt>Address</dt>
                    <dd>
                      {listing.address}, {listing.area ? `${listing.area}, ` : ""}
                      {listing.city}
                    </dd>
                  </div>
                  <div>
                    <dt>Exact location</dt>
                    <dd>
                      {listing.latitude != null
                        ? `${listing.latitude}, ${listing.longitude}`
                        : "Not set"}
                    </dd>
                  </div>
                  {listing.longTermDetails && (
                    <div>
                      <dt>Home</dt>
                      <dd>
                        {listing.longTermDetails.bedrooms ?? "?"} bed ·{" "}
                        {listing.longTermDetails.bathrooms ?? "?"} bath
                        {listing.longTermDetails.floorAreaSqft
                          ? ` · ${listing.longTermDetails.floorAreaSqft} sq ft`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {listing.shortTermDetails && (
                    <div>
                      <dt>Venue</dt>
                      <dd>
                        {listing.shortTermDetails.category.replaceAll("_", " ").toLowerCase()} · up
                        to {listing.shortTermDetails.capacity} guests
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Amenities</dt>
                    <dd>
                      {listing.amenities.map((amenity) => amenity.name).join(", ") || "None listed"}
                    </dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{formatDate(listing.createdAt)}</dd>
                  </div>
                </dl>
                <h3>Description</h3>
                <p className="admin-description">{listing.description}</p>
              </section>
              {listing.experienceDetails && (
                <section className="admin-panel">
                  <ExperienceDetailsView details={listing.experienceDetails} />
                </section>
              )}
            </div>
            <aside className="admin-detail-side">
              <section className="admin-panel admin-panel-accent">
                <h2>Decision</h2>
                <form className="admin-form" onSubmit={submit}>
                  <fieldset className="admin-choices">
                    <legend className="sr-only">Decision</legend>
                    {DECISIONS.map(([value, label, hint]) => (
                      <label key={value} className={decision === value ? "is-selected" : ""}>
                        <input
                          type="radio"
                          name="decision"
                          value={value}
                          checked={decision === value}
                          onChange={() => setDecision(value)}
                        />
                        <span>
                          <strong>{label}</strong>
                          <small>{hint}</small>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    Reason {decision === "APPROVED" ? "(optional)" : "(required)"}
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={2000}
                      rows={4}
                      placeholder="What should the provider know?"
                    />
                  </label>
                  <Feedback error={action.error} notice={action.notice} />
                  <button className="button" type="submit" disabled={action.pending}>
                    {action.pending ? "Saving…" : "Save decision"}
                  </button>
                </form>
              </section>
              <section className="admin-panel">
                <h2>Provider</h2>
                {data.provider ? (
                  <>
                    <p>
                      <Link href={`/admin/users/${data.provider.user.id}`}>
                        {data.provider.businessName || fullName(data.provider.user)}
                      </Link>
                    </p>
                    <p className="admin-sub">
                      {data.provider.user.email}
                      {data.provider.user.phone ? ` · ${data.provider.user.phone}` : ""}
                    </p>
                    <StatusBadge value={data.provider.verificationStatus} />
                  </>
                ) : (
                  <p className="admin-state">Provider not found.</p>
                )}
              </section>
              <section className="admin-panel">
                <h2>History</h2>
                {data.history.length === 0 ? (
                  <p className="admin-state">No decisions yet.</p>
                ) : (
                  <ul className="admin-timeline">
                    {data.history.map((record) => (
                      <li key={record.id}>
                        <StatusBadge value={record.decision} />
                        <span>
                          {fullName(record.admin)}
                          {record.reason ? ` — ${record.reason}` : ""}
                        </span>
                        <time>{formatDate(record.createdAt)}</time>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        )}
      </LoadState>
    </>
  );
}
