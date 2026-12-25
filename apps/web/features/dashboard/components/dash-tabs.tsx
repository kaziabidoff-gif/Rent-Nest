"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DictKey } from "@/shared/i18n";
import { useSlidingIndicator } from "@/shared/ui/motion/use-sliding-indicator";
import { useT } from "@/shared/i18n/provider";

import type { IconName } from "@/shared/ui/icons/icon-paths";

export type SideGroup = "discover" | "activity" | "manage" | "account";
export type DashTab = {
  href: string;
  label: DictKey;
  icon: IconName;
  group: SideGroup;
  exact?: boolean;
};

/** A single item under /provider belongs to the same section as its list under /host. */
export function isActiveTab(tab: DashTab, pathname: string) {
  const path = pathname.replace(/^\/provider\//, "/host/");
  return tab.exact ? path === tab.href : path === tab.href || path.startsWith(`${tab.href}/`);
}

/** Section tabs under the greeting. Wraps its own scroller so the page never scrolls sideways. */
export function DashTabs({ tabs }: { tabs: DashTab[] }) {
  const { t } = useT();
  const pathname = usePathname();
  const ref = useSlidingIndicator<HTMLElement>([pathname]);
  return (
    <nav ref={ref} className="dash-tabs glass slide-nav" aria-label={t("tab.sections")}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={isActiveTab(tab, pathname) ? "page" : undefined}
        >
          {t(tab.label)}
        </Link>
      ))}
    </nav>
  );
}
