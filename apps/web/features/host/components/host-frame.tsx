"use client";

import { useUser } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import type { DictKey } from "@/shared/i18n";
import { HOST_APPLY, storeMode } from "@/shared/mode";
import { DashboardFrame, type DashTab } from "@/features/dashboard/components/frame";
import { FunFactCard } from "@/features/dashboard/components/fun-fact";
import { StatCard, useCardValue } from "@/features/dashboard/components/stat-card";
import { loadHostBookingStats } from "../booking-stats";
import { loadHostRating } from "../host-rating";
import { NearbyPanel } from "@/features/map/components/nearby-panel";
import { NearbyProvider } from "@/features/map/components/nearby-provider";
import { useAppUser } from "@/features/shell/use-app-user";
import { IconBadge } from "@/shared/ui/surfaces";
import { ErrorState, Skeleton } from "@/shared/ui/states";
import { HostListingsProvider, useHostListings } from "./host-listings";

const TABS: DashTab[] = [
  { href: "/host", label: "tab.overview", icon: "chart", group: "discover", exact: true },
  { href: "/host/listings", label: "tab.listings", icon: "list", group: "manage" },
  { href: "/host/venues", label: "tab.venues", icon: "venue", group: "manage" },
  { href: "/host/experiences", label: "tab.experiences", icon: "spark", group: "manage" },
  { href: "/host/bookings", label: "tab.bookings", icon: "ticket", group: "activity" },
  { href: "/host/inquiries", label: "tab.inquiries", icon: "message", group: "activity" },
  { href: "/host/visits", label: "tab.visits", icon: "calendar", group: "activity" },
  { href: "/host/calendar", label: "tab.calendar", icon: "clock", group: "activity" },
  { href: "/host/inbox", label: "tab.inbox", icon: "inbox", group: "activity" },
  { href: "/host/earnings", label: "tab.earnings", icon: "wallet", group: "account" },
  { href: "/host/profile", label: "tab.profile", icon: "user", group: "account" },
];

const TIPS: DictKey[] = ["tip.1", "tip.2", "tip.3"];

function HostCards() {
  const { t } = useT();
  const { listings, status, retry } = useHostListings();
  const bookingStats = useCardValue(loadHostBookingStats);
  const rating = useCardValue(loadHostRating);
  const count = (...states: string[]) =>
    listings.filter((listing) => states.includes(listing.status)).length;
  // One tip per day, so it does not flicker on every render.
  const [tip] = useState<DictKey>(
    () => TIPS[Math.floor(Date.now() / 86_400_000) % TIPS.length] as DictKey,
  );
  return (
    <>
      <StatCard
        icon="alert"
        tone="sand"
        label={t("card.attention")}
        state={status}
        value={count("DRAFT", "REJECTED")}
        href="/host"
        onRetry={retry}
      />
      <StatCard
        icon="eye"
        tone="sage"
        label={t("card.live")}
        state={status}
        value={count("PUBLISHED")}
        href="/host/listings"
        onRetry={retry}
      />
      <StatCard
        icon="clock"
        tone="soft"
        label={t("card.review")}
        state={status}
        value={count("PENDING_REVIEW")}
        onRetry={retry}
      />
      <StatCard
        icon="inbox"
        tone="sand"
        label={t("card.requests")}
        state={bookingStats.state}
        value={bookingStats.value?.pending}
        href="/host/bookings"
        onRetry={bookingStats.retry}
      />
      <StatCard
        icon="calendar"
        tone="soft"
        label={t("card.today")}
        state={bookingStats.state}
        value={bookingStats.value?.today}
        href="/host/bookings"
        onRetry={bookingStats.retry}
      />
      <StatCard
        icon="wallet"
        tone="soft"
        label={t("card.earnings")}
        state={bookingStats.state}
        value={
          bookingStats.value
            ? `${bookingStats.value.currency} ${bookingStats.value.earningsThisMonth.toLocaleString("en-US")}`
            : undefined
        }
        href="/host/bookings"
        onRetry={bookingStats.retry}
      />
      <StatCard
        icon="star"
        tone="soft"
        label={t("card.rating")}
        state={rating.state}
        value={rating.value?.averageRating?.toFixed(1) ?? "—"}
        onRetry={rating.retry}
      />
      <div className="tip-card tip-tile glass-clear hydro hydro-sheer">
        <IconBadge name="bulb" tone="sand" size={36} />
        <div>
          <span className="stat-label">{t("card.tip")}</span>
          <p>{t(tip)}</p>
        </div>
      </div>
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
    if (!isSignedIn) {
      router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
      return;
    }
    if (status === "ready" && !verified) {
      storeMode("customer");
      router.replace(HOST_APPLY);
    }
    if (status === "ready" && verified) storeMode("host");
  }, [authLoaded, isSignedIn, status, verified, router, pathname]);

  if (status === "error")
    return (
      <div className="dash">
        <ErrorState onRetry={refresh} />
      </div>
    );
  if (!authLoaded || !isSignedIn || status !== "ready" || !verified) {
    return (
      <div className="dash" role="status" aria-label={t("host.loading")}>
        <Skeleton height={36} width={280} />
      </div>
    );
  }

  return (
    <NearbyProvider>
      <HostListingsProvider>
        <DashboardFrame
          mode="host"
          name={user?.firstName ?? t("account.account")}
          tabs={TABS}
          cards={<HostCards />}
          extra={<FunFactCard />}
          aside={<HostPanel />}
        >
          {children}
        </DashboardFrame>
      </HostListingsProvider>
    </NearbyProvider>
  );
}
