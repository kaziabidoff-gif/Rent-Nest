"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ExploreCard } from "@/features/explore/explore-card";
import "@/features/explore/explore.css";
import { getListings } from "@/features/listings/listings.api";
import type { Listing } from "@/features/listings/listings.types";
import { NearbyProvider } from "@/features/map/components/nearby-provider";
import { formatNumber, localeFor, type DictKey } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import { loadGuestHome, type GuestHome } from "../dashboard-home.api";
import { FunFactCard } from "./fun-fact";

type Shortcut = { href: string; label: DictKey; icon: SymbolName; count?: number | null };

function useGuestHome() {
  const { getToken, isSignedIn } = useAuth();
  const [home, setHome] = useState<GuestHome | null>(null);
  useEffect(() => {
    if (!isSignedIn) return;
    void getToken().then(async (token) => token && setHome(await loadGuestHome(token)));
  }, [isSignedIn, getToken]);
  return home;
}

function useNewListings() {
  const [listings, setListings] = useState<Listing[]>([]);
  useEffect(() => {
    getListings("?limit=6")
      .then((items) => setListings(items.slice(0, 6)))
      .catch(() => setListings([]));
  }, []);
  return listings;
}

/** The guest's home: what is coming up, shortcuts with real counts, and places to look at. */
export function Dashboard() {
  const { t, lang } = useT();
  const { user } = useUser();
  const home = useGuestHome();
  const listings = useNewListings();
  const when = new Intl.DateTimeFormat(localeFor(lang), {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  });
  const shortcuts: Shortcut[] = [
    { href: "/dashboard/saved", label: "tab.saved", icon: "heart", count: home?.saved },
    { href: "/dashboard/inbox", label: "tab.inbox", icon: "inbox", count: home?.messages },
    { href: "/notifications", label: "nav.notifications", icon: "bell", count: home?.alerts },
    { href: "/dashboard/visits", label: "tab.visits", icon: "calendar" },
    { href: "/dashboard/inquiries", label: "tab.inquiries", icon: "send" },
    { href: "/dashboard/reminders", label: "tab.reminders", icon: "bell" },
    { href: "/dashboard/agreements", label: "tab.agreements", icon: "agreement" },
    { href: "/dashboard/reviews", label: "tab.reviews", icon: "star" },
  ];

  return (
    <main className="guest-home">
      <h1>{t("dash.greet", { name: user?.firstName ?? t("account.account") })}</h1>
      <Link className="guest-home-search" href="/listings">
        <SymbolIcon name="search" size={22} />
        {t("explore.search")}
      </Link>

      <section>
        <h2>{t("dash.coming")}</h2>
        {home && home.coming === null && <p className="guest-home-empty">{t("state.error")}</p>}
        {home?.coming?.length === 0 && <p className="guest-home-empty">{t("dash.coming.none")}</p>}
        {home?.coming?.slice(0, 3).map((booking) => (
          <Link className="guest-home-row" key={booking.id} href={`/bookings/${booking.id}`}>
            <SymbolIcon name="bookings" size={22} />
            <span>
              <b>{booking.listing.title}</b>
              <small>{when.format(new Date(booking.startAt))}</small>
            </span>
          </Link>
        ))}
      </section>

      <nav className="guest-home-shortcuts" aria-label={t("tab.sections")}>
        {shortcuts.map((item) => (
          <Link key={item.href} href={item.href}>
            <SymbolIcon name={item.icon} size={22} />
            <span>{t(item.label)}</span>
            {item.count != null && <b>{formatNumber(lang, item.count)}</b>}
          </Link>
        ))}
      </nav>

      {listings.length > 0 && (
        <section>
          <div className="guest-home-head">
            <h2>{t("dash.explore.more")}</h2>
            <Link href="/listings">{t("dash.viewAll")}</Link>
          </div>
          <div className="guest-home-cards">
            {listings.map((listing) => (
              <ExploreCard
                key={listing.id}
                listing={listing}
                line={[listing.area, listing.city].filter(Boolean).join(", ")}
                selected={false}
              />
            ))}
          </div>
        </section>
      )}

      <NearbyProvider>
        <FunFactCard />
      </NearbyProvider>
    </main>
  );
}
