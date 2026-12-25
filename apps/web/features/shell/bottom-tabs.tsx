"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/shared/i18n/provider";
import type { DictKey } from "@/shared/i18n";
import { modeForPath } from "@/shared/mode";
import { Icon, type IconName } from "@/shared/ui/icons/icon";
import { useSlidingIndicator } from "@/shared/ui/motion/use-sliding-indicator";
import { useAppUser } from "./use-app-user";

type Tab = { href: string; label: DictKey; icon: IconName };

const CUSTOMER_TABS: Tab[] = [
  { href: "/dashboard", label: "nav.home", icon: "home" },
  { href: "/listings", label: "nav.explore", icon: "search" },
  { href: "/map", label: "nav.map", icon: "map" },
  { href: "/dashboard/saved", label: "nav.saved", icon: "heart" },
  { href: "/profile", label: "account.account", icon: "user" },
];
const GUEST_TABS: Tab[] = [
  { href: "/", label: "nav.home", icon: "home" },
  { href: "/listings", label: "nav.explore", icon: "search" },
  { href: "/map", label: "nav.map", icon: "map" },
  { href: "/sign-in", label: "nav.signIn", icon: "user" },
];

/** Phone-only floating glass tab bar (spec 12 §7.3). Navigation only; hidden on tablets and desktops by CSS. */
export function BottomTabs() {
  const { t } = useT();
  const pathname = usePathname();
  const { isSignedIn } = useAppUser();
  // Host pages have their own section navigation, so the customer tab bar would be wrong there.
  const ref = useSlidingIndicator<HTMLElement>([pathname, isSignedIn]);
  if (modeForPath(pathname) === "host") return null;
  const tabs = isSignedIn ? CUSTOMER_TABS : GUEST_TABS;
  const current = tabs
    .filter((tab) =>
      tab.href === "/" || tab.href === "/dashboard"
        ? pathname === tab.href
        : pathname === tab.href || pathname.startsWith(`${tab.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav ref={ref} className="bottom-tabs glass slide-nav" aria-label={t("nav.mobile")}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={current?.href === tab.href ? "page" : undefined}
        >
          <Icon name={tab.icon} size={22} />
          <span>{t(tab.label)}</span>
        </Link>
      ))}
    </nav>
  );
}
