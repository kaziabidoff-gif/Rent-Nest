"use client";

import Link from "next/link";
import { AdminFigures } from "@/features/admin/components/admin-figures";
import { ADMIN_GROUPS } from "@/features/admin/components/admin-nav";
import { AdminWaiting } from "@/features/admin/components/admin-waiting";

/** The admin dashboard: listings waiting for a decision, with the older totals folded away below. */
export default function AdminDashboardPage() {
  return (
    <>
      <AdminWaiting />
      <nav className="admin-also" aria-label="More listing pages">
        {ADMIN_GROUPS[0]!.pages.slice(1).map((page) => (
          <Link key={page.href} href={page.href}>
            {page.label}
          </Link>
        ))}
      </nav>
      <details className="admin-figures">
        <summary>All figures</summary>
        <AdminFigures />
      </details>
    </>
  );
}
