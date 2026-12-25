"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DictKey } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import type { Mode } from "@/shared/mode";
import { useUnreadMessages } from "@/features/messages/use-unread-messages";
import { Icon } from "@/shared/ui/icons/icon";
import { useSlidingIndicator } from "@/shared/ui/motion/use-sliding-indicator";
import type { DashTab, SideGroup } from "./dash-tabs";
import { useSidebarCollapsed } from "./use-sidebar-state";
import "./dash-sidebar.css";

const GROUP_LABEL: Record<SideGroup, DictKey> = {
  discover: "side.discover",
  activity: "side.activity",
  manage: "side.manage",
  account: "side.account",
};
const GROUP_ORDER: SideGroup[] = ["discover", "manage", "activity", "account"];

/**
 * Desktop-only side panel for the signed-in dashboards (customer and host). Rationale (spec 12 §20): these areas
 * have 7 to 11 sections people switch between, which is what vertical navigation is for; public discovery pages
 * keep the top bar because they need the width for listings and the map. Sections are grouped and icon-led,
 * and the panel collapses to an icon rail whose state is remembered. Navigation only: the API still enforces access.
 */
export function DashSidebar({ mode, tabs }: { mode: Mode; tabs: DashTab[] }) {
  const { t } = useT();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const unread = useUnreadMessages(true, pathname)[mode === "host" ? "host" : "guest"];
  const ref = useSlidingIndicator<HTMLElement>([pathname, collapsed]);
  const isActive = (tab: DashTab) =>
    tab.exact
      ? pathname === tab.href
      : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: tabs.filter((tab) => tab.group === group),
  })).filter((entry) => entry.items.length > 0);
  const primary =
    mode === "host"
      ? { href: "/host/listings", label: t("side.newListing"), icon: "plus" as const }
      : { href: "/listings", label: t("side.find"), icon: "search" as const };

  return (
    <aside className={`dash-side${collapsed ? " is-collapsed" : ""}`} aria-label={t("side.nav")}>
      <div className="dash-side-card ui-card tone-sage hydro">
        <Link className="button side-primary" href={primary.href} title={primary.label}>
          <Icon name={primary.icon} size={18} />
          <span>{primary.label}</span>
        </Link>
      </div>
      <nav
        ref={ref}
        className="side-nav slide-nav-y glass glass-frost hydro hydro-sheer hydro-bl"
        aria-label={t("side.nav")}
      >
        {groups.map(({ group, items }) => (
          <div className="side-group" key={group}>
            <p className="side-group-title">{t(GROUP_LABEL[group])}</p>
            {items.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                className="side-link"
                aria-current={isActive(tab) ? "page" : undefined}
                title={t(tab.label)}
              >
                <Icon name={tab.icon} size={20} />
                <span className="side-label">{t(tab.label)}</span>
                {tab.href.endsWith("/inbox") && unread > 0 && (
                  <span className="side-badge" aria-label={String(unread)}>
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <button
        type="button"
        className="side-collapse glass glass-frost"
        aria-pressed={collapsed}
        onClick={() => setCollapsed(!collapsed)}
        title={collapsed ? t("side.expand") : t("side.collapse")}
      >
        <Icon name="chevron" size={18} className="side-collapse-icon" />
        <span>{collapsed ? t("side.expand") : t("side.collapse")}</span>
      </button>
    </aside>
  );
}
