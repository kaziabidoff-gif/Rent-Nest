"use client";

import Link from "next/link";
import { use, useState, type FormEvent } from "react";
import {
  adminApi,
  formatDate,
  fullName,
  type AdminUserDetail,
  type UserRole,
} from "../../../../features/admin/api";
import {
  Feedback,
  LoadState,
  PageHead,
  StatusBadge,
} from "../../../../features/admin/components/admin-ui";
import { useConfirm } from "../../../../features/admin/components/confirm";
import { useAdminAction, useAdminData } from "../../../../features/admin/components/use-admin-data";

const ROLE_HELP: Record<UserRole, string> = {
  CUSTOMER: "Base role every account keeps.",
  PROVIDER: "Can manage listings once their provider profile is verified.",
  ADMIN: "Full access to this dashboard.",
};

function ProfileForm({ user, onSaved }: { user: AdminUserDetail; onSaved: () => void }) {
  const action = useAdminAction();
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName ?? "",
    phone: user.phone ?? "",
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const done = await action.run(
      (token) =>
        adminApi.updateUser(token, user.id, {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim() || null,
          phone: form.phone.trim() || null,
        }),
      "Profile saved.",
    );
    if (done) onSaved();
  }

  return (
    <form className="admin-form admin-form-grid" onSubmit={submit}>
      <label>
        First name
        <input
          required
          maxLength={100}
          value={form.firstName}
          onChange={(event) => setForm({ ...form, firstName: event.target.value })}
        />
      </label>
      <label>
        Last name
        <input
          maxLength={100}
          value={form.lastName}
          onChange={(event) => setForm({ ...form, lastName: event.target.value })}
        />
      </label>
      <label>
        Phone
        <input
          maxLength={32}
          inputMode="tel"
          value={form.phone}
          onChange={(event) => setForm({ ...form, phone: event.target.value })}
        />
      </label>
      <label>
        Email
        <input value={user.email} disabled aria-describedby="email-help" />
      </label>
      <p id="email-help" className="admin-sub admin-span">
        Email comes from the user&apos;s sign-in account and can only be changed by the user.
      </p>
      <div className="admin-span">
        <Feedback error={action.error} notice={action.notice} />
      </div>
      <div className="admin-actions admin-span">
        <button className="button" type="submit" disabled={action.pending}>
          {action.pending ? "Saving…" : "Save profile"}
        </button>
      </div>
    </form>
  );
}

function RolesForm({
  user,
  isSelf,
  onSaved,
}: {
  user: AdminUserDetail;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const action = useAdminAction();
  const confirm = useConfirm();
  const [roles, setRoles] = useState<Set<UserRole>>(new Set(user.roles));

  function toggle(role: UserRole) {
    const next = new Set(roles);
    if (next.has(role)) next.delete(role);
    else next.add(role);
    setRoles(next);
  }

  async function save() {
    const granting = roles.has("ADMIN") && !user.roles.includes("ADMIN");
    const removing = !roles.has("ADMIN") && user.roles.includes("ADMIN");
    if (
      granting &&
      !(await confirm({
        title: `Make ${fullName(user)} an admin?`,
        message: "They will get full access to this dashboard.",
        confirmLabel: "Make admin",
      }))
    )
      return;
    if (
      removing &&
      !(await confirm({
        title: `Remove admin access from ${fullName(user)}?`,
        confirmLabel: "Remove access",
        danger: true,
      }))
    )
      return;
    const done = await action.run(
      (token) => adminApi.setRoles(token, user.id, [...roles]),
      "Roles saved. The user was notified.",
    );
    if (done) onSaved();
  }

  return (
    <div className="admin-form">
      <fieldset className="admin-choices">
        <legend className="sr-only">Roles</legend>
        {(Object.keys(ROLE_HELP) as UserRole[]).map((role) => {
          const locked = role === "CUSTOMER" || (role === "ADMIN" && isSelf);
          return (
            <label key={role} className={roles.has(role) ? "is-selected" : ""}>
              <input
                type="checkbox"
                checked={roles.has(role)}
                disabled={locked}
                onChange={() => toggle(role)}
              />
              <span>
                <strong>{role.toLowerCase()}</strong>
                <small>
                  {role === "ADMIN" && isSelf
                    ? "You cannot remove your own admin access."
                    : ROLE_HELP[role]}
                </small>
              </span>
            </label>
          );
        })}
      </fieldset>
      <Feedback error={action.error} notice={action.notice} />
      <div className="admin-actions">
        <button type="button" className="button" disabled={action.pending} onClick={save}>
          {action.pending ? "Saving…" : "Save roles"}
        </button>
      </div>
    </div>
  );
}

function MessageForm({ user, onSent }: { user: AdminUserDetail; onSent: () => void }) {
  const action = useAdminAction();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const done = await action.run(
      (token) =>
        adminApi.notify(token, {
          title: title.trim(),
          message: message.trim(),
          userIds: [user.id],
        }),
      "Notification sent.",
    );
    if (done) {
      setTitle("");
      setMessage("");
      onSent();
    }
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <label>
        Title
        <input
          required
          maxLength={191}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label>
        Message
        <textarea
          required
          rows={3}
          maxLength={5000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      <Feedback error={action.error} notice={action.notice} />
      <div className="admin-actions">
        <button className="button" type="submit" disabled={action.pending || !user.isActive}>
          {action.pending ? "Sending…" : "Send notification"}
        </button>
      </div>
      {!user.isActive && (
        <p className="admin-sub">Deactivated users cannot receive notifications.</p>
      )}
    </form>
  );
}

export default function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useAdminData("admin-me", (token) => adminApi.me(token));
  const {
    data: user,
    error,
    loading,
    reload,
  } = useAdminData(`user:${id}`, (token) => adminApi.user(token, id));
  const status = useAdminAction();
  const confirm = useConfirm();
  const isSelf = me.data?.id === id;

  async function setActive(isActive: boolean) {
    if (!user) return;
    if (
      !isActive &&
      !(await confirm({
        title: `Deactivate ${fullName(user)}?`,
        message: "They will be locked out of the app's features until reactivated.",
        confirmLabel: "Deactivate",
        danger: true,
      }))
    )
      return;
    const done = await status.run(
      (token) => adminApi.updateUser(token, user.id, { isActive }),
      isActive ? "Account reactivated." : "Account deactivated.",
    );
    if (done) reload();
  }

  return (
    <>
      <PageHead eyebrow="User" title={user ? fullName(user) : "User"}>
        <Link className="button secondary" href="/admin/users">
          Back to users
        </Link>
      </PageHead>
      <LoadState loading={loading} error={error} onRetry={reload}>
        {user && (
          <div className="admin-detail">
            <div className="admin-detail-main">
              <section className="admin-panel">
                <div className="admin-panel-head">
                  <h2>Profile</h2>
                  <span className="admin-roles">
                    {user.roles.map((role) => (
                      <StatusBadge key={role} value={role} />
                    ))}
                    <StatusBadge value={user.isActive ? "ACTIVE" : "DEACTIVATED"} />
                  </span>
                </div>
                <ProfileForm key={user.updatedAt} user={user} onSaved={reload} />
              </section>
              <section className="admin-panel">
                <h2>Listings</h2>
                {user.providerProfile?.listings.length ? (
                  <ul className="admin-timeline">
                    {user.providerProfile.listings.map((listing) => (
                      <li key={listing.id}>
                        <StatusBadge value={listing.status} />
                        <span>
                          <Link href={`/admin/listings/${listing.id}`}>{listing.title}</Link> ·{" "}
                          {listing.area ? `${listing.area}, ` : ""}
                          {listing.city}
                        </span>
                        <time>{formatDate(listing.updatedAt)}</time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="admin-state">No listings.</p>
                )}
              </section>
              <section className="admin-panel">
                <h2>Recent notifications</h2>
                {user.notifications.length ? (
                  <ul className="admin-timeline">
                    {user.notifications.map((item) => (
                      <li key={item.id}>
                        <StatusBadge value={item.isRead ? "READ" : "UNREAD"} />
                        <span>
                          <strong>{item.title}</strong> — {item.message}
                        </span>
                        <time>{formatDate(item.createdAt)}</time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="admin-state">No notifications yet.</p>
                )}
              </section>
            </div>
            <aside className="admin-detail-side">
              <section className="admin-panel">
                <h2>Account</h2>
                <dl className="admin-facts">
                  <div>
                    <dt>Joined</dt>
                    <dd>{formatDate(user.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Saved listings</dt>
                    <dd>{user._count.favorites}</dd>
                  </div>
                  <div>
                    <dt>Bookings</dt>
                    <dd>{user._count.bookings}</dd>
                  </div>
                  <div>
                    <dt>Reviews</dt>
                    <dd>{user._count.reviews}</dd>
                  </div>
                  <div>
                    <dt>Admin decisions made</dt>
                    <dd>{user._count.moderationRecords}</dd>
                  </div>
                  <div>
                    <dt>Provider</dt>
                    <dd>
                      {user.providerProfile ? (
                        <>
                          <StatusBadge value={user.providerProfile.verificationStatus} />
                          {user.providerProfile.verificationNotes
                            ? ` ${user.providerProfile.verificationNotes}`
                            : ""}
                        </>
                      ) : (
                        "Not a provider"
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Clerk ID</dt>
                    <dd className="admin-mono">{user.clerkUserId}</dd>
                  </div>
                </dl>
                <Feedback error={status.error} notice={status.notice} />
                <div className="admin-actions">
                  {user.isActive ? (
                    <button
                      type="button"
                      className="button admin-danger"
                      disabled={isSelf || status.pending}
                      onClick={() => setActive(false)}
                      title={isSelf ? "You cannot deactivate yourself" : undefined}
                    >
                      Deactivate account
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button"
                      disabled={status.pending}
                      onClick={() => setActive(true)}
                    >
                      Reactivate account
                    </button>
                  )}
                  {user.providerProfile && (
                    <Link className="button secondary" href="/admin/hosts">
                      Host applications
                    </Link>
                  )}
                </div>
              </section>
              <section className="admin-panel admin-panel-accent">
                <h2>Roles</h2>
                <RolesForm
                  key={user.roles.join(",")}
                  user={user}
                  isSelf={isSelf}
                  onSaved={reload}
                />
              </section>
              <section className="admin-panel">
                <h2>Send a notification</h2>
                <MessageForm user={user} onSent={reload} />
              </section>
            </aside>
          </div>
        )}
      </LoadState>
    </>
  );
}
