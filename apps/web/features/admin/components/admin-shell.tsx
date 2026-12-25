"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LanguageSwitch } from "@/features/shell/language-switch";
import { ThemeToggle } from "@/features/shell/theme-toggle";
import { adminApi, fullName } from "../admin.api";
import { useT } from "@/shared/i18n/provider";
import { homeForMode, useStoredMode } from "@/shared/mode";
import { ConfirmProvider } from "./confirm";
import { useAdminData } from "./use-admin-data";

type NavEntry = { href: string; label: string; soon?: boolean };
const NAV: NavEntry[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/hosts", label: "Host applications" },
  { href: "/admin/listings?status=PENDING_REVIEW", label: "Listing approvals" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/listings", label: "Listings" },
  { href: "/admin/team", label: "Admin team" },
  { href: "/admin/activity", label: "Audit log" },
  { href: "/admin/notifications", label: "Notifications" },
  { href: "/admin/bookings", label: "Bookings & payments" },
  { href: "/admin/refunds", label: "Refunds" },
  { href: "/admin/reports", label: "Provider reports" },
  { href: "/admin/disputes", label: "Reports & disputes" },
  { href: "/admin/reviews", label: "Review moderation" },
  { href: "/admin/messages", label: "Chat safety" },
  { href: "/admin/categories", label: "Categories & locations" },
  { href: "/admin/content", label: "Content" },
  { href: "/admin/settings", label: "Settings" },
];

/**
 * Admin mode frame. It hides admin screens from non-admins for a clean experience, but the real
 * protection is the API: every /api/v1/admin request is refused without the ADMIN role.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useT();
  const mode = useStoredMode();
  const { isLoaded, isSignedIn } = useAuth();
  const me = useAdminData("admin-me", (token) => adminApi.me(token));

  if (!isLoaded)
    return (
      <main className="admin-gate">
        <p role="status">Loading…</p>
      </main>
    );
  if (!isSignedIn) {
    return (
      <main className="admin-gate">
        <h1>Sign in required</h1>
        <p>Sign in with an administrator account to open admin mode.</p>
        <Link className="button" href="/sign-in?redirect_url=/admin">
          Sign in
        </Link>
      </main>
    );
  }
  if (me.loading)
    return (
      <main className="admin-gate">
        <p role="status">Checking admin access…</p>
      </main>
    );
  if (me.error)
    return (
      <main className="admin-gate">
        <h1>Admin mode is unavailable</h1>
        <p className="admin-alert" role="alert">
          {me.error}
        </p>
        <button type="button" className="button" onClick={me.reload}>
          Try again
        </button>
      </main>
    );
  if (!me.data?.roles.includes("ADMIN")) {
    return (
      <main className="admin-gate">
        <h1>Administrators only</h1>
        <p>Your account does not have admin access. Ask an existing admin if you need it.</p>
        <Link className="button" href="/">
          Back to Rent &amp; Nest
        </Link>
      </main>
    );
  }

  // "Listing approvals" is the same page as "Listings" with the review filter, so the query decides which is current.
  const isActive = (entry: NavEntry) => {
    const [path = "", query] = entry.href.split("?");
    if (path === "/admin") return pathname === "/admin";
    if (!pathname.startsWith(path)) return false;
    if (path !== "/admin/listings") return true;
    const reviewing =
      searchParams.get("status") === "PENDING_REVIEW" && pathname === "/admin/listings";
    return query ? reviewing : !reviewing;
  };
  const current = NAV.find(isActive);

  return (
    <div className="admin-mode">
      <div className="admin-bar" role="region" aria-label="Admin mode">
        <Link className="admin-bar-brand" href={homeForMode(mode)} aria-label="Rent & Nest">
          rent<span>&amp;</span>nest
        </Link>
        <span className="admin-bar-label">
          <span className="admin-bar-dot" aria-hidden="true" />
          {t("admin.enter")}
        </span>
        <span className="admin-bar-user">Signed in as {fullName(me.data)}</span>
        <LanguageSwitch className="admin-bar-lang" />
        <ThemeToggle />
        <Link className="admin-bar-exit" href={homeForMode(mode)}>
          {t("admin.exit")}
        </Link>
      </div>
      <div className="admin-frame">
        <label className="admin-section-select">
          <span className="sr-only">Admin sections</span>
          <select
            value={current?.href ?? "/admin"}
            onChange={(event) => router.push(event.target.value)}
          >
            {NAV.map((entry) => (
              <option key={entry.href} value={entry.href}>
                {entry.label}
                {entry.soon ? " (soon)" : ""}
              </option>
            ))}
          </select>
        </label>
        <nav className="admin-nav" aria-label="Admin sections">
          {NAV.map((entry) => (
            <Link
              key={entry.href}
              href={entry.href}
              className={isActive(entry) ? "is-active" : ""}
              aria-current={isActive(entry) ? "page" : undefined}
            >
              {entry.label}
              {entry.soon && <span className="admin-soon-tag">Soon</span>}
            </Link>
          ))}
        </nav>
        <main className="admin-main">
          <ConfirmProvider>{children}</ConfirmProvider>
        </main>
      </div>
    </div>
  );
}
