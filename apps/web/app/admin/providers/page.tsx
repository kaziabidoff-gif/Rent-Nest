"use client";

import Link from "next/link";
import { useState } from "react";
import { adminApi, formatDate, fullName, type AdminProvider, type VerificationStatus } from "../../../lib/admin-api";
import { Feedback, LoadState, PageHead, Pager, Segmented, StatusBadge } from "../components/admin-ui";
import { useAdminAction, useAdminData } from "../components/use-admin-data";

type Filter = VerificationStatus | "ALL";
const FILTERS: Array<[Filter, string]> = [["PENDING", "To verify"], ["VERIFIED", "Verified"], ["REJECTED", "Rejected"], ["ALL", "All"]];

function ProviderRow({ provider, onDone }: { provider: AdminProvider; onDone: (message: string) => void }) {
  const action = useAdminAction();
  const [notes, setNotes] = useState(provider.verificationNotes ?? "");

  async function decide(status: VerificationStatus) {
    if (status === "REJECTED" && !notes.trim()) {
      action.setError("Add a note explaining why the provider was not approved.");
      return;
    }
    if (status === "REJECTED" && !window.confirm("Reject this provider? They will be notified.")) return;
    const done = await action.run((token) => adminApi.decideProvider(token, provider.id, status, notes.trim() || null));
    if (done) onDone(`${provider.businessName || fullName(provider.user)} is now ${status.toLowerCase()}. They were notified.`);
  }

  return (
    <li className="admin-panel admin-provider">
      <div className="admin-provider-info">
        <div className="admin-panel-head">
          <h2>{provider.businessName || fullName(provider.user)}</h2>
          <StatusBadge value={provider.verificationStatus} />
        </div>
        {provider.user ? (
          <p className="admin-sub">
            <Link href={`/admin/users/${provider.user.id}`}>{fullName(provider.user)}</Link> · {provider.user.email}{provider.user.phone ? ` · ${provider.user.phone}` : ""}{provider.user.isActive ? "" : " · deactivated"}
          </p>
        ) : null}
        <p className="admin-sub">{provider._count.listings} listing(s) · applied {formatDate(provider.createdAt)}{provider.verifiedAt ? ` · verified ${formatDate(provider.verifiedAt)}` : ""}</p>
      </div>
      <div className="admin-form">
        <label>
          Notes for the provider
          <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} placeholder="Required when rejecting" />
        </label>
        <Feedback error={action.error} notice={action.notice} />
        <div className="admin-actions">
          {provider.verificationStatus !== "VERIFIED" && <button type="button" className="button" disabled={action.pending} onClick={() => decide("VERIFIED")}>Verify provider</button>}
          {provider.verificationStatus !== "REJECTED" && <button type="button" className="button admin-danger" disabled={action.pending} onClick={() => decide("REJECTED")}>Reject</button>}
          {provider.verificationStatus !== "PENDING" && <button type="button" className="button secondary" disabled={action.pending} onClick={() => decide("PENDING")}>Move back to pending</button>}
        </div>
      </div>
    </li>
  );
}

export default function AdminProvidersPage() {
  const [status, setStatus] = useState<Filter>("PENDING");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, error, loading, reload } = useAdminData(`providers:${status}:${page}`, (token) => adminApi.providers(token, { status, page }));

  return (
    <>
      <PageHead eyebrow="Trust & safety" title="Providers" />
      <div className="admin-toolbar">
        <Segmented label="Verification status" value={status} options={FILTERS} onChange={(value) => { setStatus(value); setPage(1); }} />
      </div>
      <p className="admin-sub">Verifying a provider also gives them the provider role, so they can create and manage listings.</p>
      <Feedback notice={notice} />
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.data.length === 0}>
        <ul className="admin-list">
          {data?.data.map((provider) => <ProviderRow key={`${provider.id}:${provider.verificationStatus}`} provider={provider} onDone={(message) => { setNotice(message); reload(); }} />)}
        </ul>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </LoadState>
    </>
  );
}
