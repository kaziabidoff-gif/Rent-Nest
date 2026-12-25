"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { adminApi, formatDate, fullName } from "../../../features/admin/api";
import {
  LoadState,
  PageHead,
  Pager,
  Segmented,
  StatusBadge,
} from "../../../features/admin/components/admin-ui";
import { useAdminData } from "../../../features/admin/components/use-admin-data";

type RoleFilter = "" | "CUSTOMER" | "PROVIDER" | "ADMIN";
type StatusFilter = "" | "active" | "inactive";

export default function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<RoleFilter>("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAdminData(
    `users:${q}:${role}:${status}:${page}`,
    (token) => adminApi.users(token, { q, role, status, page }),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQ(search.trim());
    setPage(1);
  }

  return (
    <>
      <PageHead eyebrow="People" title="Users" />
      <div className="admin-toolbar">
        <Segmented<RoleFilter>
          label="Role"
          value={role}
          options={[
            ["", "Everyone"],
            ["CUSTOMER", "Customers"],
            ["PROVIDER", "Providers"],
            ["ADMIN", "Admins"],
          ]}
          onChange={(value) => {
            setRole(value);
            setPage(1);
          }}
        />
        <Segmented<StatusFilter>
          label="Account status"
          value={status}
          options={[
            ["", "Any status"],
            ["active", "Active"],
            ["inactive", "Deactivated"],
          ]}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
        <form className="admin-search" onSubmit={submit} role="search">
          <label className="sr-only" htmlFor="user-search">
            Search users
          </label>
          <input
            id="user-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or email"
            maxLength={100}
          />
          <button className="button" type="submit">
            Search
          </button>
        </form>
      </div>
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.data.length === 0}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Roles</th>
                <th>Provider</th>
                <th>Status</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((user) => (
                <tr key={user.id}>
                  <td>
                    <Link className="admin-row-title" href={`/admin/users/${user.id}`}>
                      {fullName(user)}
                    </Link>
                    <span className="admin-sub">{user.email}</span>
                  </td>
                  <td>
                    <span className="admin-roles">
                      {user.roles.map((value) => (
                        <StatusBadge key={value} value={value} />
                      ))}
                    </span>
                  </td>
                  <td>
                    {user.providerProfile ? (
                      <StatusBadge value={user.providerProfile.verificationStatus} />
                    ) : (
                      <span className="admin-sub">—</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge value={user.isActive ? "ACTIVE" : "DEACTIVATED"} />
                  </td>
                  <td>{formatDate(user.createdAt)}</td>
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
