"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import type { DictKey } from "@/shared/i18n";
import { SymbolIcon, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import { useUnreadMessages } from "@/features/messages/use-unread-messages";
import { useNavPlace } from "./use-nav-place";
import { useShellMode } from "./use-shell-mode";

type Tab = { href: string; label: DictKey; icon: SymbolName; raised?: boolean };

const CUSTOMER_TABS: Tab[] = [
  { href: "/listings", label: "nav.explore", icon: "explore" },
  { href: "/dashboard/bookings", label: "tab.bookings", icon: "bookings" },
  { href: "/listings?view=map", label: "nav.map", icon: "map", raised: true },
  { href: "/dashboard/inbox", label: "tab.inbox", icon: "inbox" },
  { href: "/profile", label: "tab.profile", icon: "person" },
];
const HOST_TABS: Tab[] = [
  { href: "/host", label: "shell.today", icon: "today" },
  { href: "/host/listings", label: "shell.listings", icon: "listings" },
  { href: "/host/calendar", label: "shell.calendar", icon: "calendar" },
  { href: "/host/inbox", label: "tab.inbox", icon: "inbox" },
  { href: "/host/earnings", label: "shell.earnings", icon: "earnings" },
];

/** The phone's bottom bar. Navigation only; hidden on computers by CSS. */
export function BottomBar() {
  const { t } = useT();
  const place = useNavPlace();
  const { isSignedIn, status, mode } = useShellMode();
  const messages = useUnreadMessages(isSignedIn && status === "ready", place);
  const tabs = mode === "host" ? HOST_TABS : CUSTOMER_TABS;
  const unread = mode === "host" ? messages.host : messages.guest;

  // The longest address that matches wins, so "Today" is not lit on every host page.
  const current = tabs
    .filter((tab) => place === tab.href || place.startsWith(`${tab.href}/`))
    .sort((first, second) => second.href.length - first.href.length)[0];

  return (
    <nav className="bottom-bar glass-strong" aria-label={t("nav.mobile")}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={tab.raised ? "is-raised" : undefined}
          aria-current={current?.href === tab.href ? "page" : undefined}
        >
          <span className="bottom-bar-icon">
            <SymbolIcon name={tab.icon} size={tab.raised ? 26 : 22} />
            {tab.icon === "inbox" && unread > 0 && (
              <span className="unread-dot" role="status" aria-label={String(unread)} />
            )}
          </span>
          <span>{t(tab.label)}</span>
        </Link>
      ))}
    </nav>
  );
}
