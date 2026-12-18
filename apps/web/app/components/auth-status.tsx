"use client";
import { useAuth, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { notificationsApi, type AppUser } from "../../lib/admin-api";

type BootstrapState = "idle" | "loading" | "ready" | "error";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Unread notification count, refreshed on navigation and whenever the notifications page changes it. */
function useUnreadCount(enabled: boolean) {
  const { getToken } = useAuth();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const [changes, setChanges] = useState(0);

  useEffect(() => {
    const onChange = () => setChanges((value) => value + 1);
    window.addEventListener("rentnest:notifications-changed", onChange);
    return () => window.removeEventListener("rentnest:notifications-changed", onChange);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const data = await notificationsApi.list(token);
        if (!cancelled) setUnread(data.unread);
      } catch {
        // The count is a convenience; the notifications page shows real errors.
      }
    })();
    return () => { cancelled = true; };
  }, [enabled, getToken, pathname, changes]);

  return enabled ? unread : 0;
}

/**
 * Admin mode switch. Navigation only: it never grants access. Admin pages and every /api/v1/admin
 * request check the ADMIN role on the server.
 */
function AdminModeSwitch() {
  const pathname = usePathname();
  const router = useRouter();
  const on = pathname === "/admin" || pathname.startsWith("/admin/");
  return (
    <button type="button" role="switch" aria-checked={on} className={`admin-switch${on ? " is-on" : ""}`} onClick={() => router.push(on ? "/" : "/admin")}>
      <span className="admin-switch-track" aria-hidden="true"><span className="admin-switch-thumb" /></span>
      Admin mode
    </button>
  );
}

export function AuthStatus() {
  const { isLoaded: authLoaded, isSignedIn, getToken, signOut } = useAuth();
  const { isLoaded: userLoaded, user } = useUser();
  const [bootstrapState, setBootstrapState] = useState<BootstrapState>("loading");
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);

  useEffect(() => {
    if (!authLoaded || !userLoaded || !isSignedIn) return;
    let cancelled = false;
    async function bootstrap() {
      try {
        const token = await getToken();
        if (!token) throw new Error("Clerk did not provide a session token.");
        const response = await fetch(`${apiUrl}/api/v1/auth/bootstrap`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
        const body = (await response.json().catch(() => null)) as { data?: AppUser; error?: { message?: string } } | null;
        if (!response.ok) throw new Error(body?.error?.message ?? `Account setup failed (${response.status}).`);
        if (!cancelled) { setAppUser(body?.data ?? null); setBootstrapState("ready"); setBootstrapError(null); }
      } catch (error) {
        if (!cancelled) { setAppUser(null); setBootstrapState("error"); setBootstrapError(error instanceof Error ? error.message : "Account setup failed."); }
      }
    }
    void bootstrap();
    return () => { cancelled = true; };
  }, [authLoaded, userLoaded, isSignedIn, getToken]);

  // Bootstrap state only applies to a signed-in session; derive it instead of resetting state in the effect.
  const status: BootstrapState = isSignedIn ? bootstrapState : "idle";
  const unread = useUnreadCount(Boolean(isSignedIn) && status === "ready");

  if (!authLoaded || !userLoaded) return <span className="auth-loading">Loading account…</span>;
  if (!isSignedIn || !user) return <><Link href="/sign-in">Sign in</Link><Link className="nav-cta" href="/sign-up">Get started</Link></>;

  const displayName = user.firstName || user.emailAddresses[0]?.emailAddress || "Account";
  // Only show the switch for the account the API confirmed; a stale user from a previous session never shows it.
  const isAdmin = Boolean(isSignedIn && status === "ready" && appUser?.clerkUserId === user.id && appUser.roles.includes("ADMIN"));

  return (
    <div className="auth-menu">
      <span className="auth-greeting">Hi, {displayName}</span>
      <Link href="/favourites">Saved</Link>
      <Link href="/bookings">My bookings</Link>
      <Link href="/provider/bookings">Provider bookings</Link>
      <Link href="/dashboard/listings">My Listings</Link>
      <Link href="/provider/venues">My venues</Link>
      <Link href="/notifications" className="nav-notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
        Notifications{unread > 0 && <span className="nav-badge" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
      </Link>
      <Link href="/profile">Account</Link>
      {isAdmin && <AdminModeSwitch />}
      {status === "loading" && <span className="auth-status">Setting up…</span>}
      {status === "error" && <span className="auth-error">{bootstrapError}</span>}
      <button className="sign-out" type="button" onClick={() => void signOut({ redirectUrl: "/" })}>Sign out</button>
    </div>
  );
}
