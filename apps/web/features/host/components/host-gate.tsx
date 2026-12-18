"use client";

import { usePathname } from "next/navigation";
import { HOST_APPLY } from "../../../shared/mode";
import { HostFrame } from "./host-frame";

/** The application page is open to everyone signed in; every other /host page needs an approved host. */
export function HostGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === HOST_APPLY) return <>{children}</>;
  return <HostFrame>{children}</HostFrame>;
}
