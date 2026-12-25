"use client";

import { useSyncExternalStore } from "react";

/** Remembered mode (spec 11 §4): customer or host only. Admin mode is never remembered. */
export type Mode = "customer" | "host";
export const MODE_KEY = "rn.mode";
const MODE_EVENT = "rn:mode-changed";

export const EXPLORE = "/listings";
export const ADMIN_HOME = "/admin";
export const CUSTOMER_HOME = "/dashboard";
export const HOST_HOME = "/host";
export const HOST_APPLY = "/host/apply";
export const HOST_PREFIXES = ["/host", "/provider"];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** The mode a path belongs to, or null when the path is mode-neutral (map, listings, about…). */
export function modeForPath(pathname: string): Mode | null {
  // The application page is for people who are not approved hosts yet, so it belongs to neither mode.
  if (matches(pathname, HOST_APPLY)) return null;
  if (HOST_PREFIXES.some((prefix) => matches(pathname, prefix))) return "host";
  if (matches(pathname, "/dashboard")) return "customer";
  return null;
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(MODE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(MODE_EVENT, callback);
  };
}

function readMode(): Mode {
  try {
    return window.localStorage.getItem(MODE_KEY) === "host" ? "host" : "customer";
  } catch {
    return "customer";
  }
}

export function storeMode(mode: Mode) {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Storage can be blocked; the mode then simply follows the current page.
  }
  window.dispatchEvent(new Event(MODE_EVENT));
}

export function useStoredMode(): Mode {
  return useSyncExternalStore(subscribe, readMode, () => "customer");
}

export function homeForMode(mode: Mode) {
  return mode === "host" ? HOST_HOME : CUSTOMER_HOME;
}

/** Where a person lands after signing in: admins on their dashboard, guests and hosts on Explore. */
export function landingPath(roles: readonly string[]) {
  return roles.includes("ADMIN") ? ADMIN_HOME : EXPLORE;
}
