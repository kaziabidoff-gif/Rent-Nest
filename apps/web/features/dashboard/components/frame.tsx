"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { DictKey } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import type { Mode } from "../../../shared/mode";
import { Skeleton } from "../../../shared/ui/states";
import "./dashboard-frame.css";

export type DashTab = { href: string; label: DictKey; exact?: boolean };

/**
 * Signed-in dashboard frame shared by customer and host (spec 11 §6.1): greeting and mode chip, section
 * tabs, overview cards, content and an optional side panel (the map). Only layout lives here; each mode
 * supplies its own cards and sections.
 */
export function DashboardFrame({ mode, name, tabs, cards, aside, extra, children }: { mode: Mode; name: string; tabs: DashTab[]; cards: React.ReactNode; aside?: React.ReactNode; extra?: React.ReactNode; children: React.ReactNode }) {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
  }, [isLoaded, isSignedIn, router, pathname]);

  if (!isLoaded || !isSignedIn) {
    return <div className="dash"><Skeleton height={36} width={280} /></div>;
  }

  const isActive = (tab: DashTab) => (tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`));

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>{t(mode === "host" ? "dash.host.greet" : "dash.greet", { name })}</h1>
        <span className={`mode-chip ${mode}`}>{t(mode === "host" ? "mode.host" : "mode.customer")}</span>
      </header>
      <nav className="dash-tabs" aria-label={t("tab.sections")}>
        {tabs.map((tab) => <Link key={tab.href} href={tab.href} aria-current={isActive(tab) ? "page" : undefined}>{t(tab.label)}</Link>)}
      </nav>
      <div className={`dash-grid${aside ? " has-aside" : ""}`}>
        <div className="dash-main">
          <section className="stat-grid" aria-label="Overview">{cards}</section>
          {children}
          {extra}
        </div>
        {aside && <div className="dash-aside">{aside}</div>}
      </div>
    </div>
  );
}
