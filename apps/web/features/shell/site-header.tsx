"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Feature4NotificationsBell } from "../notifications/notifications-bell";
import { useT } from "@/shared/i18n/provider";
import { Logo } from "@/shared/ui/brand/logo";
import { useUnreadMessages } from "@/features/messages/use-unread-messages";
import { AccountMenu } from "./account-menu";
import { HeaderSearch } from "./header-search";
import { HostSwitch } from "./host-switch";
import { LanguageSwitch } from "./language-switch";
import { ThemeToggle } from "./theme-toggle";
import { useUnreadCount } from "./use-app-user";
import { useShellMode } from "./use-shell-mode";

/**
 * Site header for every public and signed-in page (hidden inside the admin frame). All buttons here
 * are navigation only: the API decides what a user may actually do. On a phone only the logo, the
 * bell and the picture stay; the bottom bar and the picture's menu carry the rest.
 */
export function SiteHeader() {
  const { t } = useT();
  const pathname = usePathname();
  const { authLoaded, isSignedIn, status, error, mode } = useShellMode();
  const ready = isSignedIn && status === "ready";
  const unread = useUnreadCount(ready, pathname);
  const messages = useUnreadMessages(ready, pathname);
  const unreadMessages = messages[mode === "host" ? "host" : "guest"];

  return (
    <header className="site-header">
      <Logo />

      {mode === "customer" && (
        <Suspense>
          <HeaderSearch />
        </Suspense>
      )}

      <nav className="site-actions" aria-label={t("nav.primary")}>
        <span className="header-wide">
          <HostSwitch />
        </span>
        <span className={isSignedIn ? "header-wide" : undefined}>
          <LanguageSwitch />
          <ThemeToggle />
        </span>
        {authLoaded && !isSignedIn && (
          <Link className="nav-signin" href="/sign-in">
            {t("nav.signIn")}
          </Link>
        )}
        {!authLoaded && <span className="avatar-skeleton" aria-hidden="true" />}
        {authLoaded && isSignedIn && (
          <>
            {mode === "customer" && (
              <>
                <Link className="header-link header-wide" href="/dashboard/bookings">
                  {t("tab.bookings")}
                </Link>
                <Link className="header-link header-wide" href="/dashboard/inbox">
                  {t("tab.inbox")}
                  {unreadMessages > 0 && <span className="unread-dot" />}
                </Link>
              </>
            )}
            {mode === "customer" && (
              <span className="header-bell">
                <Feature4NotificationsBell unread={unread} />
              </span>
            )}
            <AccountMenu />
          </>
        )}
      </nav>

      {status === "error" && error && (
        <p className="header-error" role="alert">
          {t("account.setupError")}
        </p>
      )}
    </header>
  );
}
