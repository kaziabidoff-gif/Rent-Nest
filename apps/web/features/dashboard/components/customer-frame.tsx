"use client";

import { useUser } from "@clerk/nextjs";
import { getFavourites } from "../../favourites/api";
import { notificationsApi } from "../../admin/api";
import { useT } from "../../../shared/i18n/provider";
import { NearbyPanel } from "../../map/components/nearby-panel";
import { NearbyProvider, useNearby } from "../../map/components/nearby-provider";
import { FunFactCard } from "./fun-fact";
import { DashboardFrame, type DashTab } from "./frame";
import { StatCard, useCardValue } from "./stat-card";

const TABS: DashTab[] = [
  { href: "/dashboard", label: "tab.explore", exact: true },
  { href: "/dashboard/saved", label: "tab.saved" },
  { href: "/dashboard/bookings", label: "tab.bookings" },
  { href: "/dashboard/inquiries", label: "tab.inquiries" },
  { href: "/dashboard/visits", label: "tab.visits" },
  { href: "/dashboard/inbox", label: "tab.inbox" },
  { href: "/dashboard/profile", label: "tab.profile" },
];

const loadSaved = (token: string) => getFavourites(token).then((items) => items.length);
const loadUnread = (token: string) => notificationsApi.list(token).then((data) => data.unread);

function CustomerCards() {
  const { t } = useT();
  const saved = useCardValue(loadSaved);
  const unread = useCardValue(loadUnread);
  const nearby = useNearby();
  return (
    <>
      <StatCard label={t("card.saved")} state={saved.state} value={saved.value} href="/dashboard/saved" onRetry={saved.retry} />
      <StatCard label={t("card.unread")} state={unread.state} value={unread.value} href="/dashboard/inbox" onRetry={unread.retry} />
      <StatCard label={t("card.nearby")} state={nearby.status} value={nearby.listings.length} href="/map" onRetry={nearby.retry} />
      <StatCard label={t("card.bookings")} state="soon" />
      <StatCard label={t("card.messages")} state="soon" />
    </>
  );
}

/** Customer dashboard frame: cards, section tabs and the map panel (spec 11 §7.1). */
export function CustomerFrame({ children }: { children: React.ReactNode }) {
  const { user } = useUser();
  const { t } = useT();
  return (
    <NearbyProvider>
      <DashboardFrame mode="customer" name={user?.firstName ?? t("account.account")} tabs={TABS} cards={<CustomerCards />} extra={<FunFactCard />} aside={<NearbyPanel />}>
        {children}
      </DashboardFrame>
    </NearbyProvider>
  );
}
