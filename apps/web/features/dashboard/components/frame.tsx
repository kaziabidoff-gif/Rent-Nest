"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useT } from "@/shared/i18n/provider";
import type { Mode } from "@/shared/mode";
import { Skeleton } from "@/shared/ui/states/states";
import { DashHeader } from "./dash-header";
import { DashSidebar } from "./dash-sidebar";
import { DashTabs, type DashTab } from "./dash-tabs";
import "./dashboard-frame.css";

export type { DashTab } from "./dash-tabs";

/**
 * Signed-in dashboard frame shared by customer and host (spec 11 §6.1): greeting and mode chip, section
 * tabs, overview cards, content and an optional side panel (the map). Only layout lives here; each mode
 * supplies its own cards and sections.
 */
export function DashboardFrame({
  mode,
  name,
  tabs,
  cards,
  aside,
  extra,
  children,
}: {
  mode: Mode;
  name: string;
  tabs: DashTab[];
  cards: React.ReactNode;
  aside?: React.ReactNode;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn)
      router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
  }, [isLoaded, isSignedIn, router, pathname]);

  if (!isLoaded || !isSignedIn) {
    return (
      <div className="dash">
        <Skeleton height={36} width={280} />
      </div>
    );
  }

  // The map band sits in the middle of the overview page only; the other sections stay focused on their lists.
  const onOverview = pathname === tabs[0]?.href;
  // A chat needs the room, so the inbox shows no overview cards.
  const inInbox = pathname.includes("/inbox");

  return (
    <div className="dash dash-shell">
      <DashSidebar mode={mode} tabs={tabs} />
      <div className="dash-body">
        <DashHeader mode={mode} name={name} />
        <DashTabs tabs={tabs} />
        <div className="dash-main">
          {!inInbox && (
            <section className="stat-grid" aria-label={t("card.overview")}>
              {cards}
            </section>
          )}
          {aside && onOverview && <div className="dash-map-band">{aside}</div>}
          {children}
          {!inInbox && extra}
        </div>
      </div>
    </div>
  );
}
