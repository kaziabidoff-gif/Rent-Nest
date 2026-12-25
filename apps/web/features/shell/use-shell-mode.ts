import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  HOST_APPLY,
  HOST_HOME,
  modeForPath,
  storeMode,
  useStoredMode,
  type Mode,
} from "@/shared/mode";
import { useAppUser } from "./use-app-user";

/** Explore is where a customer starts. */
const EXPLORE = "/listings";

/**
 * Whether the navigation shows the customer or the host side. Navigation only: the API still checks
 * the PROVIDER role and VERIFIED profile on every request.
 */
export function useShellMode() {
  const account = useAppUser();
  const pathname = usePathname();
  const router = useRouter();
  const stored = useStoredMode();
  const pathMode = pathname === EXPLORE ? "customer" : modeForPath(pathname);
  const hostStatus = account.appUser?.hostStatus ?? "NONE";
  // Only approved hosts have a host side; a stale remembered "host" falls back once the API says otherwise.
  const mode: Mode =
    account.status === "ready" && hostStatus !== "VERIFIED" ? "customer" : (pathMode ?? stored);

  // Being on a mode's pages remembers that mode (§10).
  useEffect(() => {
    if (pathMode && pathMode !== stored) storeMode(pathMode);
  }, [pathMode, stored]);

  function switchTo(next: Mode) {
    if (next === "host" && hostStatus !== "VERIFIED") {
      router.push(HOST_APPLY);
      return;
    }
    storeMode(next);
    router.push(next === "host" ? HOST_HOME : EXPLORE);
  }

  return { ...account, mode, hostStatus, switchTo };
}
