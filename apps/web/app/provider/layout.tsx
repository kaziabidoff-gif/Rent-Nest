import type { Metadata } from "next";
import { HostGate } from "@/features/host/components/host-gate";
import "@/features/host/provider.css";

export const metadata: Metadata = { title: "Host · Rent & Nest" };

/** Single bookings, inquiries and visits keep the host menu, like the lists under /host. */
export default function ProviderLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <HostGate>{children}</HostGate>;
}
