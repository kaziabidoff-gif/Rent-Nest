"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/shared/i18n/provider";
import type { DictKey } from "@/shared/i18n";
import { modeForPath } from "@/shared/mode";
import { Icon, type IconName } from "@/shared/ui/icons/icon";
import { useSlidingIndicator } from "@/shared/ui/motion/use-sliding-indicator";
import { useAppUser } from "./use-app-user";
import { useNavPlace } from "./use-nav-place";
import { useUnreadMessages } from "@/features/messages/use-unread-messages";

type Tab = { href: string; label: DictKey; icon: IconName; highlight?: boolean };

const INBOX = "/dashboard/inbox";
const CUSTOMER_TABS: Tab[] = [
  { href: "/listings", label: "nav.explore", icon: "search" },
  { href: "/dashboard/bookings", label: "tab.bookings", icon: "ticket" },
  { href: "/listings?view=map", label: "nav.map", icon: "map", highlight: true },
  { href: INBOX, label: "tab.inbox", icon: "inbox" },
  { href: "/profile", label: "tab.profile", icon: "user" },
];
const GUEST_TABS: Tab[] = [
  { href: "/", label: "nav.home", icon: "home" },
  { href: "/listings", label: "nav.explore", icon: "search" },
  { href: "/listings?view=map", label: "nav.map", icon: "map" },
  { href: "/sign-in", label: "nav.signIn", icon: "user" },
];

/** Phone-only floating glass tab bar (spec 12 §7.3). Navigation only; hidden on tablets and desktops by CSS. */
export function BottomTabs() {
  const { t } = useT();
  const pathname = usePathname();
  const place = useNavPlace();
  const { isSignedIn, status } = useAppUser();
  const unread = useUnreadMessages(isSignedIn && status === "ready", pathname).total;
  // Host pages have their own section navigation, so the customer tab bar would be wrong there.
  const ref = useSlidingIndicator<HTMLElement>([pathname, isSignedIn]);
  if (modeForPath(pathname) === "host") return null;
  const tabs = isSignedIn ? CUSTOMER_TABS : GUEST_TABS;
  const current = tabs
    .filter((tab) =>
      tab.href === "/" || tab.href === "/dashboard"
        ? place === tab.href
        : place === tab.href || place.startsWith(`${tab.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav ref={ref} className="bottom-tabs glass slide-nav" aria-label={t("nav.mobile")}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={tab.highlight ? "is-highlight" : undefined}
          aria-current={current?.href === tab.href ? "page" : undefined}
        >
          <Icon name={tab.icon} size={22} />
          {tab.href === INBOX && unread > 0 && (
            <span className="tab-dot" role="status" aria-label={String(unread)} />
          )}
          <span>{t(tab.label)}</span>
        </Link>
      ))}
    </nav>
  );
}
