"use client";

import Link from "next/link";
import { useState } from "react";
import {
  adminApi,
  formatDate,
  fullName,
  type VerificationStatus,
} from "../../../features/admin/api";
import { useT } from "../../../shared/i18n/provider";
import {
  LoadState,
  PageHead,
  Pager,
  Segmented,
  StatusBadge,
} from "../../../features/admin/components/admin-ui";
import { useAdminData } from "../../../features/admin/components/use-admin-data";

type Filter = VerificationStatus | "ALL";
const FILTERS: Array<[Filter, string]> = [
  ["PENDING", "To review"],
  ["VERIFIED", "Approved"],
  ["REJECTED", "Rejected"],
  ["ALL", "All"],
];

/** Host applications: a table with a detail page per applicant (audit AD4). */
export default function AdminHostsPage() {
  const { t } = useT();
  const [status, setStatus] = useState<Filter>("PENDING");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAdminData(`hosts:${status}:${page}`, (token) =>
    adminApi.providers(token, { status, page }),
  );

  return (
    <>
      <PageHead eyebrow="Trust & safety" title="Host applications" />
      <div className="admin-toolbar">
        <Segmented
          label="Application status"
          value={status}
          options={FILTERS}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>
      <p className="admin-sub">
        Approving an application also gives the person the provider role, so they can create and
        manage listings.
      </p>
      <LoadState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={data?.data.length === 0}
        emptyText={status === "PENDING" ? t("state.adminClear") : undefined}
      >
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Hosting</th>
                <th>Where</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((host) => (
                <tr key={host.id}>
                  <td>
                    {host.user ? (
                      <>
                        <strong>{fullName(host.user)}</strong>
                        <p className="admin-meta">{host.user.email}</p>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {(host.hostingTypes ?? []).map((type) => type.toLowerCase()).join(", ") || "—"}
                  </td>
                  <td>{[host.area, host.city].filter(Boolean).join(", ") || "—"}</td>
                  <td>{host.submittedAt ? formatDate(host.submittedAt) : "—"}</td>
                  <td>
                    <StatusBadge value={host.verificationStatus} />
                  </td>
                  <td>
                    <Link href={`/admin/hosts/${host.id}`}>Open</Link>
                  </td>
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
