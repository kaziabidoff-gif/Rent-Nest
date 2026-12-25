"use client";

import { messagesApi } from "@/features/messages/messages.api";
import { useUser } from "@clerk/nextjs";
import { loadUpcomingCount } from "@/features/bookings/upcoming";
import { getFavourites } from "@/features/favourites/favourites.api";
import { feature4Api } from "@/features/notifications/notifications.api";
import { useT } from "@/shared/i18n/provider";
import { NearbyPanel } from "@/features/map/components/nearby-panel";
import { NearbyProvider, useNearby } from "@/features/map/components/nearby-provider";
import { FunFactCard } from "./fun-fact";
import { DashboardFrame, type DashTab } from "./frame";
import { StatCard, useCardValue } from "./stat-card";

const TABS: DashTab[] = [
  { href: "/dashboard", label: "tab.explore", icon: "compass", group: "discover", exact: true },
  { href: "/dashboard/saved", label: "tab.saved", icon: "heart", group: "discover" },
  { href: "/dashboard/bookings", label: "tab.bookings", icon: "ticket", group: "activity" },
  { href: "/dashboard/inquiries", label: "tab.inquiries", icon: "message", group: "activity" },
  { href: "/dashboard/visits", label: "tab.visits", icon: "calendar", group: "activity" },
  { href: "/dashboard/reminders", label: "tab.reminders", icon: "clock", group: "activity" },
  { href: "/dashboard/agreements", label: "tab.agreements", icon: "shield", group: "activity" },
  { href: "/dashboard/reviews", label: "tab.reviews", icon: "star", group: "activity" },
  { href: "/dashboard/inbox", label: "tab.inbox", icon: "inbox", group: "activity" },
  { href: "/dashboard/profile", label: "tab.profile", icon: "user", group: "account" },
];

const loadSaved = (token: string) => getFavourites(token).then((items) => items.length);
const loadUnread = (token: string) => feature4Api.list(token).then((data) => data.unread);

const loadMessages = (token: string) =>
  messagesApi.unreadCounts(token).then((counts) => counts.guest);

function CustomerCards() {
  const { t } = useT();
  const saved = useCardValue(loadSaved);
  const upcoming = useCardValue(loadUpcomingCount);
  const unread = useCardValue(loadUnread);
  const messages = useCardValue(loadMessages);
  const nearby = useNearby();
  return (
    <>
      <StatCard
        icon="heart"
        tone="sage"
        label={t("card.saved")}
        state={saved.state}
        value={saved.value}
        href="/dashboard/saved"
        onRetry={saved.retry}
      />
      <StatCard
        icon="bell"
        tone="sand"
        label={t("card.unread")}
        state={unread.state}
        value={unread.value}
        href="/notifications"
        onRetry={unread.retry}
      />
      <StatCard
        icon="pin"
        tone="forest"
        label={t("card.nearby")}
        state={nearby.status}
        value={nearby.listings.length}
        href="/listings?view=map"
        onRetry={nearby.retry}
      />
      <StatCard
        icon="ticket"
        label={t("card.bookings")}
        state={upcoming.state}
        value={upcoming.value}
        href="/dashboard/bookings"
        onRetry={upcoming.retry}
      />
      <StatCard
        icon="message"
        label={t("card.messages")}
        state={messages.state}
        value={messages.value}
        href="/dashboard/inbox"
        onRetry={messages.retry}
      />
    </>
  );
}

/** Customer dashboard frame: cards, section tabs and the map panel (spec 11 §7.1). */
export function CustomerFrame({ children }: { children: React.ReactNode }) {
  const { user } = useUser();
  const { t } = useT();
  return (
    <NearbyProvider>
      <DashboardFrame
        mode="customer"
        name={user?.firstName ?? t("account.account")}
        tabs={TABS}
        cards={<CustomerCards />}
        extra={<FunFactCard />}
        aside={<NearbyPanel />}
      >
        {children}
      </DashboardFrame>
    </NearbyProvider>
  );
}
