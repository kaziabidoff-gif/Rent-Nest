"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { createContext, createElement, useCallback, useContext, useEffect, useState } from "react";
import type { AppUser } from "../../features/admin/api";
import { feature4Api } from "../../features/reminders/feature4-notifications-api";

export type BootstrapState = "idle" | "loading" | "ready" | "error";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const REFETCH_AFTER_MS = 30_000;

/**
 * Loads the app user (`/auth/bootstrap`) for the signed-in Clerk user and refreshes it when the tab
 * regains focus, so a role granted by an admin shows up without signing out.
 */
function useAppUserState() {
  const { isLoaded: authLoaded, isSignedIn, getToken } = useAuth();
  const { isLoaded: userLoaded, user } = useUser();
  const [state, setState] = useState<BootstrapState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!authLoaded || !userLoaded || !isSignedIn) return;
    let cancelled = false;
    let lastRun = 0;
    async function bootstrap() {
      lastRun = Date.now();
      try {
        const token = await getToken();
        if (!token) throw new Error("Clerk did not provide a session token.");
        const response = await fetch(`${apiUrl}/api/v1/auth/bootstrap`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        });
        const body = (await response.json().catch(() => null)) as {
          data?: AppUser;
          error?: { message?: string };
        } | null;
        if (!response.ok)
          throw new Error(body?.error?.message ?? `Account setup failed (${response.status}).`);
        if (!cancelled) {
          setAppUser(body?.data ?? null);
          setState("ready");
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) {
          setAppUser(null);
          setState("error");
          setError(caught instanceof Error ? caught.message : "Account setup failed.");
        }
      }
    }
    void bootstrap();
    const onFocus = () => {
      if (Date.now() - lastRun > REFETCH_AFTER_MS) void bootstrap();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [authLoaded, userLoaded, isSignedIn, getToken, refreshKey]);

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);
  const status: BootstrapState = isSignedIn ? state : "idle";
  // Only trust the API user for the account Clerk currently shows; a stale user never leaks across sessions.
  const confirmedUser =
    status === "ready" && user && appUser?.clerkUserId === user.id ? appUser : null;
  return {
    authLoaded: authLoaded && userLoaded,
    isSignedIn: Boolean(isSignedIn),
    user,
    appUser: confirmedUser,
    status,
    error,
    refresh,
  };
}

type AppUserValue = ReturnType<typeof useAppUserState>;
const AppUserContext = createContext<AppUserValue | null>(null);

/** One bootstrap request for the whole page, shared by the header and the host guard. */
export function AppUserProvider({ children }: { children: React.ReactNode }) {
  return createElement(AppUserContext.Provider, { value: useAppUserState() }, children);
}

export function useAppUser(): AppUserValue {
  const value = useContext(AppUserContext);
  if (!value) throw new Error("useAppUser must be used inside AppUserProvider.");
  return value;
}

/** Unread notification count, refreshed on navigation and whenever the notifications page changes it. */
export function useUnreadCount(enabled: boolean, pathname: string) {
  const { getToken } = useAuth();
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
        const data = await feature4Api.list(token);
        if (!cancelled) setUnread(data.unread);
      } catch {
        // The count is a convenience; the notifications page shows real errors.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, getToken, pathname, changes]);

  return enabled ? unread : 0;
}
