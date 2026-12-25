"use client";

import Link from "next/link";
import { use, useState } from "react";
import {
  adminApi,
  formatDate,
  fullName,
  type VerificationStatus,
} from "@/features/admin/admin.api";
import { Feedback, LoadState, PageHead, StatusBadge } from "@/features/admin/components/admin-ui";
import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAdminAction, useAdminData } from "@/features/admin/components/use-admin-data";

export default function AdminHostDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const {
    data: host,
    error,
    loading,
    reload,
  } = useAdminData(`host:${id}`, (token) => adminApi.provider(token, id));
  const action = useAdminAction();
  const confirm = useConfirm();
  const [notes, setNotes] = useState<string | null>(null);
  const note = notes ?? host?.verificationNotes ?? "";

  async function decide(status: VerificationStatus) {
    if (!host) return;
    if (status === "REJECTED" && !note.trim()) {
      action.setError(
        "Add a note explaining why the application was not approved. The applicant will see it.",
      );
      return;
    }
    const applicant = fullName(host.user);
    if (
      status === "REJECTED" &&
      !(await confirm({
        title: `Reject ${applicant}'s application?`,
        message: "They will be notified and will see this note:",
        detail: note.trim(),
        confirmLabel: "Reject application",
        danger: true,
      }))
    )
      return;
    if (
      status === "VERIFIED" &&
      !(await confirm({
        title: `Approve ${applicant} as a host?`,
        message: "They get the provider role and can enter Host Mode.",
        confirmLabel: "Approve",
      }))
    )
      return;
    const done = await action.run(
      (token) => adminApi.decideProvider(token, host.id, status, note.trim() || null),
      status === "VERIFIED"
        ? "Approved. They were notified."
        : status === "REJECTED"
          ? "Rejected. They were notified."
          : "Moved back to pending.",
    );
    if (done) reload();
  }

  async function tickId(checked: boolean) {
    if (!host) return;
    if (
      checked &&
      !(await confirm({
        title: `Have you checked ${fullName(host.user)}'s ID?`,
        message: "Their listings will show a Verified badge to everyone.",
        confirmLabel: "Yes, I checked it",
      }))
    )
      return;
    const done = await action.run(
      (token) => adminApi.setIdChecked(token, host.id, checked),
      checked ? "Marked as ID checked." : "The Verified badge was removed.",
    );
    if (done) reload();
  }

  return (
    <>
      <PageHead eyebrow="Host application" title={host ? fullName(host.user) : "Application"}>
        <Link className="button secondary" href="/admin/hosts">
          ← All applications
        </Link>
      </PageHead>
      <LoadState loading={loading} error={error} onRetry={reload}>
        {host && (
          <div className="admin-columns">
            <section className="admin-panel">
              <div className="admin-panel-head">
                <h2>Application</h2>
                <StatusBadge value={host.verificationStatus} />
              </div>
              <dl className="admin-facts">
                <div>
                  <dt>Applicant</dt>
                  <dd>
                    {host.user ? (
                      <Link href={`/admin/users/${host.user.id}`}>{fullName(host.user)}</Link>
                    ) : (
                      "—"
                    )}{" "}
                    · {host.user?.email}
                  </dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{host.user?.phone ?? "—"}</dd>
                </div>
                <div>
                  <dt>Wants to host</dt>
                  <dd>
                    {(host.hostingTypes ?? []).map((type) => type.toLowerCase()).join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt>Where</dt>
                  <dd>{[host.area, host.city].filter(Boolean).join(", ") || "—"}</dd>
                </div>
                <div>
                  <dt>Bio</dt>
                  <dd>{host.bio ?? "—"}</dd>
                </div>
                <div>
                  <dt>ID or photo</dt>
                  <dd>
                    {host.documentUrl ? (
                      <a href={host.documentUrl} target="_blank" rel="noopener noreferrer">
                        Open (link works for 5 minutes)
                      </a>
                    ) : host.hasDocument ? (
                      "Could not create a link. Try again."
                    ) : (
                      "None uploaded"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>ID checked</dt>
                  <dd>{host.idCheckedAt ? formatDate(host.idCheckedAt) : "Not yet"}</dd>
                </div>
                <div>
                  <dt>Submitted</dt>
                  <dd>{formatDate(host.submittedAt)}</dd>
                </div>
                <div>
                  <dt>Last decision</dt>
                  <dd>{formatDate(host.reviewedAt)}</dd>
                </div>
                <div>
                  <dt>Listings</dt>
                  <dd>{host._count.listings}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel admin-form">
              <h2>Decision</h2>
              <label>
                Note for the applicant
                <textarea
                  rows={4}
                  value={note}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={2000}
                  placeholder="Required when rejecting. The applicant sees this."
                />
              </label>
              {host.verificationStatus === "VERIFIED" && (
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={Boolean(host.idCheckedAt)}
                    disabled={action.pending}
                    onChange={(event) => void tickId(event.target.checked)}
                  />{" "}
                  ID checked. Tick only after you have seen their ID.
                </label>
              )}
              <Feedback error={action.error} notice={action.notice} />
              <div className="admin-actions">
                {host.verificationStatus !== "VERIFIED" && (
                  <button
                    type="button"
                    className="button"
                    disabled={action.pending}
                    onClick={() => decide("VERIFIED")}
                  >
                    Approve
                  </button>
                )}
                {host.verificationStatus !== "REJECTED" && (
                  <button
                    type="button"
                    className="button admin-danger"
                    disabled={action.pending}
                    onClick={() => decide("REJECTED")}
                  >
                    Reject
                  </button>
                )}
                {host.verificationStatus !== "PENDING" && (
                  <button
                    type="button"
                    className="button secondary"
                    disabled={action.pending}
                    onClick={() => decide("PENDING")}
                  >
                    Move back to pending
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </LoadState>
    </>
  );
}
