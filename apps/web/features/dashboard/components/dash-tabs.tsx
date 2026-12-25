"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DictKey } from "../../../shared/i18n";
import { useSlidingIndicator } from "../../../shared/ui/motion/use-sliding-indicator";
import { useT } from "../../../shared/i18n/provider";

import type { IconName } from "../../../shared/ui/icons/icon-paths";

export type SideGroup = "discover" | "activity" | "manage" | "account";
export type DashTab = {
  href: string;
  label: DictKey;
  icon: IconName;
  group: SideGroup;
  exact?: boolean;
};

/** Section tabs under the greeting. Wraps its own scroller so the page never scrolls sideways. */
export function DashTabs({ tabs }: { tabs: DashTab[] }) {
  const { t } = useT();
  const pathname = usePathname();
  const isActive = (tab: DashTab) =>
    tab.exact
      ? pathname === tab.href
      : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
  const ref = useSlidingIndicator<HTMLElement>([pathname]);
  return (
    <nav ref={ref} className="dash-tabs glass slide-nav" aria-label={t("tab.sections")}>
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={isActive(tab) ? "page" : undefined}>
          {t(tab.label)}
        </Link>
      ))}
    </nav>
  );
}
