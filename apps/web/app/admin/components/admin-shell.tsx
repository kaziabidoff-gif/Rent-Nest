"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminApi, fullName } from "../../../lib/admin-api";
import { useAdminData } from "./use-admin-data";

const NAV: Array<[href: string, label: string]> = [
  ["/admin", "Overview"],
  ["/admin/listings", "Listings"],
  ["/admin/providers", "Providers"],
  ["/admin/users", "Users"],
  ["/admin/notifications", "Notifications"],
  ["/admin/activity", "Activity"],
];

/**
 * Admin mode frame. It hides admin screens from non-admins for a clean experience, but the real
 * protection is the API: every /api/v1/admin request is refused without the ADMIN role.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useAuth();
  const me = useAdminData("admin-me", (token) => adminApi.me(token));

  if (!isLoaded) return <main className="admin-gate"><p role="status">Loading…</p></main>;
  if (!isSignedIn) {
    return <main className="admin-gate"><h1>Sign in required</h1><p>Sign in with an administrator account to open admin mode.</p><Link className="button" href="/sign-in?redirect_url=/admin">Sign in</Link></main>;
  }
  if (me.loading) return <main className="admin-gate"><p role="status">Checking admin access…</p></main>;
  if (me.error) return <main className="admin-gate"><h1>Admin mode is unavailable</h1><p className="admin-alert" role="alert">{me.error}</p><button type="button" className="button" onClick={me.reload}>Try again</button></main>;
  if (!me.data?.roles.includes("ADMIN")) {
    return <main className="admin-gate"><h1>Administrators only</h1><p>Your account does not have admin access. Ask an existing admin if you need it.</p><Link className="button" href="/">Back to Rent &amp; Nest</Link></main>;
  }

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  return (
    <div className="admin-mode">
      <div className="admin-bar" role="region" aria-label="Admin mode">
        <span className="admin-bar-label"><span className="admin-bar-dot" aria-hidden="true" />Admin mode</span>
        <span className="admin-bar-user">Signed in as {fullName(me.data)}</span>
        <Link className="admin-bar-exit" href="/">Exit admin mode</Link>
      </div>
      <div className="admin-frame">
        <nav className="admin-nav" aria-label="Admin sections">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className={isActive(href) ? "is-active" : ""} aria-current={isActive(href) ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <main className="admin-main">{children}</main>
      </div>
    </div>
  );
}
