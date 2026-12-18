"use client";

import { useUser } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "../../../shared/i18n/provider";
import type { DictKey } from "../../../shared/i18n";
import { HOST_APPLY, storeMode } from "../../../shared/mode";
import { DashboardFrame, type DashTab } from "../../dashboard/components/frame";
import { FunFactCard } from "../../dashboard/components/fun-fact";
import { StatCard } from "../../dashboard/components/stat-card";
import { NearbyPanel } from "../../map/components/nearby-panel";
import { NearbyProvider } from "../../map/components/nearby-provider";
import { useAppUser } from "../../../shared/shell/use-app-user";
import { ErrorState, Skeleton } from "../../../shared/ui/states";
import { HostListingsProvider, useHostListings } from "./host-listings";

const TABS: DashTab[] = [
  { href: "/host", label: "tab.overview", exact: true },
  { href: "/host/listings", label: "tab.listings" },
  { href: "/host/venues", label: "tab.venues" },
  { href: "/host/experiences", label: "tab.experiences" },
  { href: "/host/bookings", label: "tab.bookings" },
  { href: "/host/inquiries", label: "tab.inquiries" },
  { href: "/host/visits", label: "tab.visits" },
  { href: "/host/calendar", label: "tab.calendar" },
  { href: "/host/inbox", label: "tab.inbox" },
  { href: "/host/earnings", label: "tab.earnings" },
  { href: "/host/profile", label: "tab.profile" },
];

const TIPS: DictKey[] = ["tip.1", "tip.2", "tip.3"];

function HostCards() {
  const { t } = useT();
  const { listings, status, retry } = useHostListings();
  const count = (...states: string[]) => listings.filter((listing) => states.includes(listing.status)).length;
  // One tip per day, so it does not flicker on every render.
  const [tip] = useState<DictKey>(() => TIPS[Math.floor(Date.now() / 86_400_000) % TIPS.length] as DictKey);
  return (
    <>
      <StatCard label={t("card.attention")} state={status} value={count("DRAFT", "REJECTED")} href="/host" onRetry={retry} />
      <StatCard label={t("card.live")} state={status} value={count("PUBLISHED")} href="/host/listings" onRetry={retry} />
      <StatCard label={t("card.review")} state={status} value={count("PENDING_REVIEW")} onRetry={retry} />
      <StatCard label={t("card.requests")} state="soon" />
      <StatCard label={t("card.today")} state="soon" />
      <StatCard label={t("card.earnings")} state="soon" />
      <StatCard label={t("card.views")} state="soon" />
      <StatCard label={t("card.rating")} state="soon" />
      <div className="stat-card tip-card"><span className="stat-label">{t("card.tip")}</span><span>{t(tip)}</span></div>
    </>
  );
}

function HostPanel() {
  const { listings } = useHostListings();
  return <NearbyPanel ownListings={listings} />;
}

/**
 * Host area guard and frame. Everyone except approved hosts is sent to the application page, and the
 * remembered mode resets. This is a convenience: the API still refuses host actions without the
 * PROVIDER role and a VERIFIED profile.
 */
export function HostFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useT();
  const { user } = useUser();
  const { authLoaded, isSignedIn, appUser, status, refresh } = useAppUser();
  const verified = appUser?.hostStatus === "VERIFIED";

  useEffect(() => {
    if (!authLoaded) return;
    if (!isSignedIn) { router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`); return; }
    if (status === "ready" && !verified) { storeMode("customer"); router.replace(HOST_APPLY); }
    if (status === "ready" && verified) storeMode("host");
  }, [authLoaded, isSignedIn, status, verified, router, pathname]);

  if (status === "error") return <div className="dash"><ErrorState onRetry={refresh} /></div>;
  if (!authLoaded || !isSignedIn || status !== "ready" || !verified) {
    return <div className="dash" role="status" aria-label={t("host.loading")}><Skeleton height={36} width={280} /></div>;
  }

  return (
    <NearbyProvider>
      <HostListingsProvider>
        <DashboardFrame mode="host" name={user?.firstName ?? t("account.account")} tabs={TABS} cards={<HostCards />} extra={<FunFactCard />} aside={<HostPanel />}>
          {children}
        </DashboardFrame>
      </HostListingsProvider>
    </NearbyProvider>
  );
}

