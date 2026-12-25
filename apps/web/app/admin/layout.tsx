import type { Metadata } from "next";
import { AdminShell } from "../../features/admin/components/admin-shell";
import "../../features/admin/admin.css";

export const metadata: Metadata = {
  title: "Admin · Rent & Nest",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AdminShell>{children}</AdminShell>;
}
