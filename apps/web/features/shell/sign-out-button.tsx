"use client";

import { useClerk } from "@clerk/nextjs";
import type { ReactNode } from "react";

/**
 * Signs out, then does a full page load of the home page. A hard navigation drops the router's cached
 * signed-in pages (e.g. the landing redirect) and the server-side session snapshot, so the next click on
 * "Sign in" opens a clean sign-in page instead of bouncing back to the page the user came from.
 */
export function SignOutAction({ role, children }: { role?: "menuitem"; children: ReactNode }) {
  const { signOut } = useClerk();
  return (
    <button
      type="button"
      role={role}
      onClick={() => {
        void signOut(() => window.location.assign("/"));
      }}
    >
      {children}
    </button>
  );
}
