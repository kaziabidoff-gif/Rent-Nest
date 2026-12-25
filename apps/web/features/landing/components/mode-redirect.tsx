"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homeForMode, useStoredMode } from "../../../shared/mode";

/**
 * Signed-in visitors never see the landing page: they go to their last-used dashboard. The remembered
 * mode lives in localStorage, so this has to run in the browser. Host pages themselves send anyone who
 * is not an approved host to the application page, so a stale "host" memory cannot grant anything.
 */
export function ModeRedirect() {
  const router = useRouter();
  const mode = useStoredMode();
  useEffect(() => {
    router.replace(homeForMode(mode));
  }, [router, mode]);
  return (
    <main className="landing-redirect" aria-busy="true">
      <span className="avatar-skeleton" aria-hidden="true" />
    </main>
  );
}
