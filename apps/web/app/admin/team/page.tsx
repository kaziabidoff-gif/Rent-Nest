"use client";

import Link from "next/link";
import { useState } from "react";
import { adminApi, fullName, type AdminUserSummary } from "../../../features/admin/api";
import { Feedback, LoadState, PageHead } from "../../../features/admin/components/admin-ui";
import { useConfirm } from "../../../features/admin/components/confirm";
import { useAdminAction, useAdminData } from "../../../features/admin/components/use-admin-data";

/** Admin team: who holds ADMIN, with grant and remove through the existing roles endpoint. The API protects the last admin. */
export default function AdminTeamPage() {
  const admins = useAdminData("team", (token) =>
    adminApi.users(token, { role: "ADMIN", status: "active" }),
  );
  const me = useAdminData("team-me", (token) => adminApi.me(token));
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const found = useAdminData(`team-search:${submitted}`, (token) =>
    submitted ? adminApi.users(token, { q: submitted }) : Promise.resolve(null),
  );
  const action = useAdminAction();
  const confirm = useConfirm();

  async function change(user: AdminUserSummary, grant: boolean) {
    const name = fullName(user);
    const ok = await confirm(
      grant
        ? {
            title: `Make ${name} an admin?`,
            message: "They will get full access to this dashboard.",
            confirmLabel: "Make admin",
          }
        : {
            title: `Remove admin access from ${name}?`,
            confirmLabel: "Remove access",
            danger: true,
          },
    );
    if (!ok) return;
    const roles = grant
      ? [...user.roles, "ADMIN" as const]
      : user.roles.filter((role) => role !== "ADMIN");
    const done = await action.run(
      (token) => adminApi.setRoles(token, user.id, roles),
      grant ? `${name} is now an admin.` : `${name} is no longer an admin.`,
    );
    if (done) {
      admins.reload();
      found.reload();
    }
  }

  return (
    <>
      <PageHead eyebrow="Access" title="Admin team" />
      <Feedback error={action.error} notice={action.notice} />
      <LoadState
        loading={admins.loading}
        error={admins.error}
        onRetry={admins.reload}
        empty={admins.data?.data.length === 0}
      >
        <ul className="admin-list">
          {admins.data?.data.map((user) => (
            <li key={user.id} className="admin-panel admin-panel-head">
              <span>
                <Link href={`/admin/users/${user.id}`}>
                  <strong>{fullName(user)}</strong>
                </Link>
                <p className="admin-meta">{user.email}</p>
              </span>
              {me.data?.id === user.id ? (
                <span className="admin-sub">You</span>
              ) : (
                <button
                  type="button"
                  className="button admin-danger"
                  disabled={action.pending}
                  onClick={() => change(user, false)}
                >
                  Remove admin
                </button>
              )}
            </li>
          ))}
        </ul>
      </LoadState>

      <section className="admin-panel admin-form">
        <h2>Add an admin</h2>
        <form
          className="admin-filters"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(query.trim());
          }}
        >
          <label>
            Find a user by name or email
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={100}
            />
          </label>
          <button className="button secondary" type="submit">
            Search
          </button>
        </form>
        {submitted && (
          <LoadState
            loading={found.loading}
            error={found.error}
            onRetry={found.reload}
            empty={found.data?.data.length === 0}
          >
            <ul className="admin-list">
              {found.data?.data.map((user) => (
                <li key={user.id} className="admin-panel-head">
                  <span>
                    {fullName(user)} · <span className="admin-meta">{user.email}</span>
                  </span>
                  {user.roles.includes("ADMIN") ? (
                    <span className="admin-sub">Already an admin</span>
                  ) : (
                    <button
                      type="button"
                      className="button"
                      disabled={action.pending || !user.isActive}
                      onClick={() => change(user, true)}
                    >
                      Make admin
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </LoadState>
        )}
      </section>
    </>
  );
}
