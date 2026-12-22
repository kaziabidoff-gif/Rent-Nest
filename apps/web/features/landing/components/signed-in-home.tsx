"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { HomeMap } from "../../map/home/home-map";
import { HOST_HOME, useStoredMode } from "../../../shared/mode";

/**
 * Home for signed-in people: guests get the map, hosts go to their dashboard. The remembered mode lives
 * in localStorage, so this has to run in the browser. Host pages themselves send anyone who is not an
 * approved host to the application page, so a stale "host" memory cannot grant anything.
 */
export function SignedInHome() {
  const router = useRouter();
  const mode = useStoredMode();
  useEffect(() => { if (mode === "host") router.replace(HOST_HOME); }, [router, mode]);
  if (mode === "host") return <main className="landing-redirect" aria-busy="true"><span className="avatar-skeleton" aria-hidden="true" /></main>;
  return <main className="landing"><HomeMap /></main>;
}
