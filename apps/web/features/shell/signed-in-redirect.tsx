"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { EXPLORE, landingPath, storeMode } from "@/shared/mode";
import { useAppUser } from "./use-app-user";

/** Sends a signed-in person to their first page, once their roles are known. */
export function SignedInRedirect() {
  const router = useRouter();
  const { authLoaded, isSignedIn, appUser, status } = useAppUser();
  useEffect(() => {
    if (!authLoaded) return;
    // If the account could not be loaded, Explore still works and the header says what went wrong.
    if (!isSignedIn || status === "error") {
      router.replace(EXPLORE);
      return;
    }
    if (!appUser) return;
    storeMode("customer");
    router.replace(landingPath(appUser.roles));
  }, [router, authLoaded, isSignedIn, appUser, status]);
  return (
    <main className="landing-redirect" aria-busy="true">
      <span className="avatar-skeleton" aria-hidden="true" />
    </main>
  );
}
