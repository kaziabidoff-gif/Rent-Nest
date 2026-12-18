import type { Metadata } from "next";
import { HostGate } from "../../features/host/components/host-gate";
import "../../features/host/provider.css";

export const metadata: Metadata = { title: "Host · Rent & Nest" };

export default function HostLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <HostGate>{children}</HostGate>;
}
