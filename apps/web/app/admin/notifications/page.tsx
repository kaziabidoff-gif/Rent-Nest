"use client";

import { useState, type FormEvent } from "react";
import {
  adminApi,
  fullName,
  type AdminUserSummary,
  type Audience,
} from "../../../features/admin/api";
import { Feedback, PageHead, Segmented } from "../../../features/admin/components/admin-ui";
import { useConfirm } from "../../../features/admin/components/confirm";
import { useAdminAction, useAdminData } from "../../../features/admin/components/use-admin-data";

type Mode = "audience" | "users";
const AUDIENCES: Array<[Audience, string]> = [
  ["ALL", "Everyone"],
  ["CUSTOMERS", "Customers"],
  ["PROVIDERS", "Providers"],
  ["ADMINS", "Admins"],
];

function UserPicker({
  selected,
  onAdd,
}: {
  selected: AdminUserSummary[];
  onAdd: (user: AdminUserSummary) => void;
}) {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const results = useAdminData(`pick:${q}`, (token) =>
    q
      ? adminApi.users(token, { q, status: "active" })
      : Promise.resolve({ data: [] as AdminUserSummary[] }),
  );
  const chosen = new Set(selected.map((user) => user.id));

  return (
    <div className="admin-picker">
      <div className="admin-search">
        <label className="sr-only" htmlFor="pick-user">
          Find a user
        </label>
        <input
          id="pick-user"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              setQ(search.trim());
            }
          }}
          placeholder="Find by name or email"
          maxLength={100}
        />
        <button type="button" className="button secondary" onClick={() => setQ(search.trim())}>
          Find
        </button>
      </div>
      {q && results.loading && (
        <p className="admin-state" role="status">
          Searching…
        </p>
      )}
      {results.error && (
        <p className="admin-alert" role="alert">
          {results.error}
        </p>
      )}
      {q && results.data?.data.length === 0 && (
        <p className="admin-state">No active users match.</p>
      )}
      <ul className="admin-pick-results">
        {results.data?.data.map((user) => (
          <li key={user.id}>
            <span>
              {fullName(user)} <span className="admin-sub">{user.email}</span>
            </span>
            <button
              type="button"
              className="admin-link-button"
              disabled={chosen.has(user.id)}
              onClick={() => onAdd(user)}
            >
              {chosen.has(user.id) ? "Added" : "Add"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AdminNotificationsPage() {
  const action = useAdminAction();
  const confirm = useConfirm();
  const [mode, setMode] = useState<Mode>("audience");
  const [audience, setAudience] = useState<Audience>("ALL");
  const [recipients, setRecipients] = useState<AdminUserSummary[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "users" && recipients.length === 0) {
      action.setError("Add at least one user.");
      return;
    }
    const label =
      mode === "audience"
        ? AUDIENCES.find(([value]) => value === audience)?.[1].toLowerCase()
        : `${recipients.length} user(s)`;
    if (
      !(await confirm({
        title: `Send "${title.trim()}" to ${label}?`,
        message: "People will see it in their notifications straight away.",
        confirmLabel: "Send",
      }))
    )
      return;
    const result = await action.run((token) =>
      adminApi.notify(token, {
        title: title.trim(),
        message: message.trim(),
        ...(mode === "audience" ? { audience } : { userIds: recipients.map((user) => user.id) }),
      }),
    );
    if (result) {
      action.setNotice(`Sent to ${result.sent} user(s).`);
      setTitle("");
      setMessage("");
      setRecipients([]);
    }
  }

  return (
    <>
      <PageHead eyebrow="Communication" title="Send a notification" />
      <form className="admin-panel admin-form admin-compose" onSubmit={submit}>
        <div>
          <span className="admin-label">Recipients</span>
          <Segmented<Mode>
            label="Recipient type"
            value={mode}
            options={[
              ["audience", "A group"],
              ["users", "Specific users"],
            ]}
            onChange={setMode}
          />
        </div>
        {mode === "audience" ? (
          <Segmented label="Audience" value={audience} options={AUDIENCES} onChange={setAudience} />
        ) : (
          <>
            <UserPicker
              selected={recipients}
              onAdd={(user) => setRecipients([...recipients, user])}
            />
            {recipients.length > 0 && (
              <ul className="admin-chips" aria-label="Selected users">
                {recipients.map((user) => (
                  <li key={user.id}>
                    {fullName(user)}
                    <button
                      type="button"
                      aria-label={`Remove ${fullName(user)}`}
                      onClick={() =>
                        setRecipients(recipients.filter((item) => item.id !== user.id))
                      }
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <label>
          Title
          <input
            required
            maxLength={191}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Scheduled maintenance tonight"
          />
        </label>
        <label>
          Message
          <textarea
            required
            rows={5}
            maxLength={5000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>
        <p className="admin-sub">
          Only active accounts receive it. It appears in each user&apos;s Notifications page.
        </p>
        <Feedback error={action.error} notice={action.notice} />
        <div className="admin-actions">
          <button className="button" type="submit" disabled={action.pending}>
            {action.pending ? "Sending…" : "Send notification"}
          </button>
        </div>
      </form>
    </>
  );
}
