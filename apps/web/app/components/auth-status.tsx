"use client";
import { useAuth, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
type BootstrapState = "idle" | "loading" | "ready" | "error";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export function AuthStatus() {
  const { isLoaded: authLoaded, isSignedIn, getToken, signOut } = useAuth();
  const { isLoaded: userLoaded, user } = useUser();
  const [bootstrapState, setBootstrapState] = useState<BootstrapState>("idle");
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [applicationRoles, setApplicationRoles] = useState<string[]>([]);
  useEffect(() => {
    if (!authLoaded || !userLoaded || !isSignedIn) { setBootstrapState("idle"); setBootstrapError(null); setApplicationRoles([]); return; }
    let cancelled = false;
    async function bootstrap() {
      setBootstrapState("loading"); setBootstrapError(null);
      try {
        const token = await getToken();
        if (!token) throw new Error("Clerk did not provide a session token.");
        const response = await fetch(`${apiUrl}/api/v1/auth/bootstrap`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
        const body = (await response.json().catch(() => null)) as { data?: { roles?: string[] }; error?: { message?: string } } | null;
        if (!response.ok) throw new Error(body?.error?.message ?? `Account setup failed (${response.status}).`);
        if (!cancelled) { setApplicationRoles(body?.data?.roles ?? []); setBootstrapState("ready"); }
      } catch (error) { if (!cancelled) { setBootstrapState("error"); setBootstrapError(error instanceof Error ? error.message : "Account setup failed."); } }
    }
    void bootstrap(); return () => { cancelled = true; };
  }, [authLoaded, userLoaded, isSignedIn, getToken]);
  if (!authLoaded || !userLoaded) return <span className="auth-loading">Loading account…</span>;
  if (!isSignedIn || !user) return <><Link href="/sign-in">Sign in</Link><Link className="nav-cta" href="/sign-up">Get started</Link></>;
  const displayName = user.firstName || user.emailAddresses[0]?.emailAddress || "Account";
  return <div className="auth-menu"><span className="auth-greeting">Hi, {displayName}</span><Link href="/profile">Account</Link><Link href="/bookings">My bookings</Link><Link href="/provider/bookings">Provider bookings</Link>{applicationRoles.includes("ADMIN") && <Link href="/admin">Admin</Link>}{bootstrapState === "loading" && <span className="auth-status">Setting up…</span>}{bootstrapState === "error" && <span className="auth-error">{bootstrapError}</span>}<button className="sign-out" type="button" onClick={() => void signOut({ redirectUrl: "/" })}>Sign out</button></div>;
}
