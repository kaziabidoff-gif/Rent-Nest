"use client";

import Link from "next/link";
import { useState } from "react";
import { adminApi, formatDate, fullName } from "../../../lib/admin-api";
import { LoadState, PageHead, Pager, StatusBadge } from "../components/admin-ui";
import { useAdminData } from "../components/use-admin-data";

export default function AdminActivityPage() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAdminData(`moderation:${page}`, (token) => adminApi.moderation(token, page));

  return (
    <>
      <PageHead eyebrow="Audit trail" title="Activity" />
      <p className="admin-sub">Every listing decision, who made it and why. Role, account and provider changes are sent to the affected user as notifications.</p>
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.data.length === 0}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>When</th><th>Decision</th><th>Listing</th><th>Admin</th><th>Reason</th></tr></thead>
            <tbody>
              {data?.data.map((record) => (
                <tr key={record.id}>
                  <td>{formatDate(record.createdAt)}</td>
                  <td><StatusBadge value={record.decision} /></td>
                  <td>{record.listing ? <Link href={`/admin/listings/${record.listing.id}`}>{record.listing.title}</Link> : "—"}</td>
                  <td><Link href={`/admin/users/${record.admin.id}`}>{fullName(record.admin)}</Link></td>
                  <td>{record.reason ?? <span className="admin-sub">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </LoadState>
    </>
  );
}
