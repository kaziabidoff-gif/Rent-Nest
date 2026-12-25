// Feature 4: Notifications, Calendar & Reminders (Maisha)
"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { feature4Api } from "./notifications.api";
import { FEATURE4_STRINGS, feature4ErrorText } from "./notifications.strings";
import type { AppNotification } from "./notifications.types";
import "./notifications-bell.css";

const SHOWN = 6;
const REFRESH_MS = 60_000;
// The header's unread count and the notifications page already listen for this event.
const announceChange = () => window.dispatchEvent(new Event("rentnest:notifications-changed"));

/** Header bell. The badge count comes from the header; the list loads when the panel opens. */
export function Feature4NotificationsBell({ unread }: { unread: number }) {
  const { t, lang } = useT();
  const s = FEATURE4_STRINGS[lang];
  const pathname = usePathname();
  const { getToken } = useAuth();
  // The panel belongs to the page it was opened on, so navigating closes it.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Due reminders arrive while a page is open, so the count is refreshed every minute in visible tabs.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") announceChange();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenFor(null);
        button.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenFor(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  async function run(action?: (token: string) => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError(s.sessionExpired);
        return;
      }
      if (action) await action(token);
      setItems((await feature4Api.list(token)).notifications);
      announceChange();
    } catch (caught) {
      setError(feature4ErrorText(s, caught));
    } finally {
      setBusy(false);
    }
  }

  function openFrom(item: AppNotification) {
    setOpenFor(null);
    if (!item.isRead) void run((token) => feature4Api.markRead(token, item.id));
  }

  function toggle() {
    if (open) {
      setOpenFor(null);
      return;
    }
    setOpenFor(pathname);
    void run();
  }

  const time = (value: string) =>
    new Intl.DateTimeFormat(localeFor(lang), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Dhaka",
    }).format(new Date(value));
  // Unread first; the API already sorts newest first.
  const shown = items
    ? [...items.filter((item) => !item.isRead), ...items.filter((item) => item.isRead)].slice(
        0,
        SHOWN,
      )
    : [];

  return (
    <div className="f4-bell" ref={root}>
      <button
        ref={button}
        type="button"
        className="nav-bell"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          unread ? t("nav.notificationsUnread", { count: unread }) : t("nav.notifications")
        }
        onClick={toggle}
      >
        <Icon name="bell" size={20} />
        {unread > 0 && (
          <span className="nav-badge" aria-hidden="true">
            {unread > 99 ? `${formatNumber(lang, 99)}+` : formatNumber(lang, unread)}
          </span>
        )}
      </button>
      {open && (
        <div className="f4-bell-panel" role="dialog" aria-label={s.bellTitle}>
          <div className="f4-bell-head">
            <h2>{s.bellTitle}</h2>
            {unread > 0 && (
              <button
                type="button"
                className="f4-link"
                disabled={busy}
                onClick={() => run(feature4Api.markAllRead)}
              >
                {s.markAll}
              </button>
            )}
          </div>
          {error && (
            <p className="f4-message is-error" role="alert">
              {error}{" "}
              <button type="button" className="f4-link" onClick={() => run()}>
                {s.retry}
              </button>
            </p>
          )}
          {!items && !error && (
            <p className="f4-muted" role="status">
              {s.loading}
            </p>
          )}
          {items?.length === 0 && <p className="f4-muted">{s.bellEmpty}</p>}
          {shown.length > 0 && (
            <ul className="f4-bell-list">
              {shown.map((item) => (
                <li key={item.id} className={item.isRead ? undefined : "is-unread"}>
                  <p className="f4-bell-title">
                    {!item.isRead && <span className="sr-only">{s.unread}: </span>}
                    {item.path ? (
                      <Link href={item.path} onClick={() => openFrom(item)}>
                        {item.title}
                      </Link>
                    ) : (
                      item.title
                    )}
                  </p>
                  <p>{item.message}</p>
                  <div className="f4-bell-meta">
                    <time dateTime={item.createdAt}>{time(item.createdAt)}</time>
                    {!item.isRead && (
                      <button
                        type="button"
                        className="f4-link"
                        disabled={busy}
                        aria-label={`${s.markRead}: ${item.title}`}
                        onClick={() => run((token) => feature4Api.markRead(token, item.id))}
                      >
                        {s.markRead}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="f4-bell-foot">
            <Link href="/notifications" onClick={() => setOpenFor(null)}>
              {s.seeAll}
            </Link>
            <Link href="/dashboard/reminders" onClick={() => setOpenFor(null)}>
              {s.reminders}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
