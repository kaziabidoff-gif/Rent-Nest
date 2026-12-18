import type { Metadata } from "next";
import { HostGate } from "../../components/host/host-gate";
import "./provider.css";

export const metadata: Metadata = { title: "Host · Rent & Nest" };

export default function HostLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <HostGate>{children}</HostGate>;
}
