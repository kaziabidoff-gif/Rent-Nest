"use client";

import { useEffect } from "react";
import { refundsAdminApi } from "@/features/payments/refunds-admin.api";
import { adminApi } from "../admin.api";
import type { AdminCount } from "./admin-nav";
import { useAdminData } from "./use-admin-data";

export const ADMIN_CHANGED = "rn:admin-changed";
/** Tells the menu to count again after a decision. */
export const announceAdminChange = () => window.dispatchEvent(new Event(ADMIN_CHANGED));

async function loadCounts(token: string): Promise<Record<AdminCount, number>> {
  const [overview, refunds] = await Promise.all([
    adminApi.overview(token),
    refundsAdminApi.list(token),
  ]);
  return {
    listings: overview.listings.PENDING_REVIEW + overview.pendingChanges,
    hosts: overview.providersPending,
    reviews: overview.flaggedReviews,
    reports: overview.openReports + overview.listingReports,
    refunds: refunds.filter((refund) => refund.status === "PENDING").length,
  };
}

/** How many things are waiting in each group. A failed count shows as no number. */
export function useAdminCounts() {
  const { data, reload } = useAdminData("admin-counts", loadCounts);
  useEffect(() => {
    window.addEventListener(ADMIN_CHANGED, reload);
    return () => window.removeEventListener(ADMIN_CHANGED, reload);
  }, [reload]);
  return data;
}
