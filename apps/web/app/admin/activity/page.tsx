"use client";

import Link from "next/link";
import { useState } from "react";
import { adminApi, formatDate, fullName } from "../../../features/admin/api";
import { LoadState, PageHead, Pager } from "../../../features/admin/components/admin-ui";
import { useAdminData } from "../../../features/admin/components/use-admin-data";

const ACTIONS = [
  "USER_UPDATED",
  "USER_ROLES_CHANGED",
  "USER_ACTIVATED",
  "USER_DEACTIVATED",
  "HOST_APPROVED",
  "HOST_REJECTED",
  "HOST_RESET_PENDING",
  "LISTING_APPROVED",
  "LISTING_REJECTED",
  "LISTING_FLAGGED",
  "REVIEW_APPROVED",
  "REVIEW_REJECTED",
  "REPORT_RESOLVED",
  "REPORT_DISMISSED",
  "AMENITY_CREATED",
  "AMENITY_DELETED",
  "NOTIFICATION_SENT",
];
const TARGETS = [
  "USER",
  "PROVIDER_PROFILE",
  "LISTING",
  "NOTIFICATION",
  "REVIEW",
  "REVIEW_REPORT",
  "AMENITY",
];

const targetHref = (type: string, id: string | null) => {
  if (!id) return null;
  if (type === "USER") return `/admin/users/${id}`;
  if (type === "LISTING") return `/admin/listings/${id}`;
  if (type === "PROVIDER_PROFILE") return `/admin/hosts/${id}`;
  if (type === "REVIEW") return "/admin/reviews";
  if (type === "REVIEW_REPORT") return "/admin/disputes";
  if (type === "AMENITY") return "/admin/categories";
  return null;
};

/** Audit log: every admin action, read-only. Filter by admin, action, target and date. */
export default function AdminAuditPage() {
  const [filters, setFilters] = useState({
    adminId: "",
    action: "",
    targetType: "",
    from: "",
    to: "",
  });
  const [page, setPage] = useState(1);
  const team = useAdminData("audit-admins", (token) => adminApi.users(token, { role: "ADMIN" }));
  const { data, error, loading, reload } = useAdminData(
    `audit:${JSON.stringify(filters)}:${page}`,
    (token) =>
      adminApi.audit(token, {
        ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
        page,
      }),
  );
  const set = (key: keyof typeof filters) => (value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  return (
    <>
      <PageHead eyebrow="Audit trail" title="Audit log" />
      <p className="admin-sub">
        Every admin action, who did it and what changed. This list is read-only.
      </p>
      <div className="admin-filters">
        <label>
          Admin
          <select value={filters.adminId} onChange={(event) => set("adminId")(event.target.value)}>
            <option value="">Anyone</option>
            {team.data?.data.map((user) => (
              <option key={user.id} value={user.id}>
                {fullName(user)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Action
          <select value={filters.action} onChange={(event) => set("action")(event.target.value)}>
            <option value="">Any action</option>
            {ACTIONS.map((action) => (
              <option key={action} value={action}>
                {action.replaceAll("_", " ").toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Target
          <select
            value={filters.targetType}
            onChange={(event) => set("targetType")(event.target.value)}
          >
            <option value="">Any target</option>
            {TARGETS.map((target) => (
              <option key={target} value={target}>
                {target.replaceAll("_", " ").toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={filters.from}
            onChange={(event) => set("from")(event.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={filters.to}
            onChange={(event) => set("to")(event.target.value)}
          />
        </label>
      </div>
      <LoadState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={data?.data.length === 0}
        emptyText="No admin actions match these filters."
      >
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Admin</th>
                <th>Action</th>
                <th>What</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((entry) => {
                const href = targetHref(entry.targetType, entry.targetId);
                return (
                  <tr key={entry.id}>
                    <td>{formatDate(entry.createdAt)}</td>
                    <td>
                      <Link href={`/admin/users/${entry.admin.id}`}>{fullName(entry.admin)}</Link>
                    </td>
                    <td>{entry.action.replaceAll("_", " ").toLowerCase()}</td>
                    <td>
                      {href ? <Link href={href}>{entry.summary}</Link> : entry.summary}
                      {entry.metadata && (
                        <p className="admin-meta">{JSON.stringify(entry.metadata)}</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </LoadState>
    </>
  );
}
