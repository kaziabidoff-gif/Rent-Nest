import type { Metadata } from "next";
import { CustomerFrame } from "../../features/dashboard/components/customer-frame";

export const metadata: Metadata = { title: "Dashboard · Rent & Nest" };

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <CustomerFrame>{children}</CustomerFrame>;
}
