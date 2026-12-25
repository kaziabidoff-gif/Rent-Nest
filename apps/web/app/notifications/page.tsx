"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate } from "@/features/admin/admin.api";
import { feature4Api } from "@/features/notifications/notifications.api";
import type { AppNotification } from "@/features/notifications/notifications.types";
import { errorMessage } from "@/features/admin/components/use-admin-data";
import "@/features/notifications/notifications.css";

type Loaded = { ownerId: string; items: AppNotification[]; error?: string };

/** The signed-in user's notifications from admins and the platform. Opening the page marks nothing read; the user decides. */
export default function NotificationsPage() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Your session has expired. Sign in again.");
        const data = await feature4Api.list(token);
        if (!cancelled) setLoaded({ ownerId: userId, items: data.notifications });
      } catch (error) {
        if (!cancelled) setLoaded({ ownerId: userId, items: [], error: errorMessage(error) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId, getToken, version]);

  async function mark(id?: string) {
    setBusy(true);
    try {
      const token = await getToken();
      if (!token) return;
      if (id) await feature4Api.markRead(token, id);
      else await feature4Api.markAllRead(token);
      setVersion((value) => value + 1);
      window.dispatchEvent(new Event("rentnest:notifications-changed"));
    } catch (error) {
      setLoaded((current) => (current ? { ...current, error: errorMessage(error) } : current));
    } finally {
      setBusy(false);
    }
  }

  if (!isLoaded)
    return (
      <main className="notifications-page">
        <p role="status">Loading…</p>
      </main>
    );
  if (!isSignedIn)
    return (
      <main className="notifications-page">
        <h1>Notifications</h1>
        <p>Sign in to see your notifications.</p>
        <Link className="button" href="/sign-in">
          Sign in
        </Link>
      </main>
    );

  const mine = loaded?.ownerId === userId ? loaded : null;
  const unread = mine?.items.filter((item) => !item.isRead).length ?? 0;

  return (
    <main className="notifications-page">
      <header className="notifications-head">
        <div>
          <div className="eyebrow">Your account</div>
          <h1>Notifications</h1>
        </div>
        {unread > 0 && (
          <button type="button" className="button secondary" disabled={busy} onClick={() => mark()}>
            Mark all as read
          </button>
        )}
      </header>
      {!mine && <p role="status">Loading…</p>}
      {mine?.error && (
        <p className="notifications-error" role="alert">
          {mine.error}
        </p>
      )}
      {mine && !mine.error && mine.items.length === 0 && (
        <p className="muted">You have no notifications yet.</p>
      )}
      <ul className="notifications-list">
        {mine?.items.map((item) => (
          <li key={item.id} className={item.isRead ? "" : "is-unread"}>
            <div>
              <h2>
                {item.path ? (
                  <Link href={item.path} onClick={() => !item.isRead && void mark(item.id)}>
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </h2>
              <p>{item.message}</p>
              <time className="muted">{formatDate(item.createdAt)}</time>
            </div>
            {!item.isRead && (
              <button
                type="button"
                className="notifications-mark"
                disabled={busy}
                onClick={() => mark(item.id)}
              >
                Mark as read
              </button>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
