"use client";

import { SignOutAction } from "./sign-out-button";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Feature4NotificationsBell } from "../notifications/notifications-bell";
import { useT } from "@/shared/i18n/provider";
import type { DictKey } from "@/shared/i18n";
import {
  CUSTOMER_HOME,
  HOST_APPLY,
  HOST_HOME,
  modeForPath,
  storeMode,
  useStoredMode,
  type Mode,
} from "@/shared/mode";
import { Icon } from "@/shared/ui/icons/icon";
import { Logo } from "@/shared/ui/brand/logo";
import { LanguageSwitch } from "./language-switch";
import { ThemeToggle } from "./theme-toggle";
import { useAppUser, useUnreadCount } from "./use-app-user";

type NavItem = { href: string; label: DictKey };

const SIGNED_OUT_NAV: NavItem[] = [
  { href: "/listings", label: "nav.explore" },
  { href: "/map", label: "nav.map" },
  { href: "/about", label: "nav.about" },
];
const CUSTOMER_NAV: NavItem[] = [
  { href: "/listings", label: "nav.explore" },
  { href: "/map", label: "nav.map" },
  { href: "/dashboard/saved", label: "nav.saved" },
];
const HOST_NAV: NavItem[] = [
  { href: "/host/listings", label: "nav.listings" },
  { href: "/host/venues", label: "nav.venues" },
  { href: "/host/experiences", label: "nav.experiences" },
  { href: "/host/bookings", label: "nav.bookings" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Site header for every public and signed-in page (hidden inside the admin frame). All buttons here
 * are navigation only: the API decides what a user may actually do.
 */
export function SiteHeader() {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { authLoaded, isSignedIn, user, appUser, status, error } = useAppUser();
  const hostStatus = appUser?.hostStatus ?? "NONE";
  const unread = useUnreadCount(isSignedIn && status === "ready", pathname);
  const stored = useStoredMode();
  const pathMode = modeForPath(pathname);
  // Host Mode only exists for approved hosts; a stale remembered "host" falls back to customer once the API says otherwise.
  const mode: Mode =
    status === "ready" && hostStatus !== "VERIFIED" ? "customer" : (pathMode ?? stored);
  // Menus belong to the page they were opened on, so navigating closes them without an effect.
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [avatarFor, setAvatarFor] = useState<string | null>(null);
  const sheetOpen = sheetFor === pathname;
  const avatarOpen = avatarFor === pathname;

  // Being on a mode's pages remembers that mode (§10).
  useEffect(() => {
    if (pathMode && pathMode !== stored) storeMode(pathMode);
  }, [pathMode, stored]);

  useEffect(() => {
    if (!sheetOpen && !avatarOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSheetFor(null);
        setAvatarFor(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen, avatarOpen]);

  const isAdmin = Boolean(appUser?.roles.includes("ADMIN"));
  const navItems = !isSignedIn ? SIGNED_OUT_NAV : mode === "host" ? HOST_NAV : CUSTOMER_NAV;

  function switchMode() {
    setSheetFor(null);
    if (mode === "host") {
      storeMode("customer");
      router.push(CUSTOMER_HOME);
      return;
    }
    // Only an approved host enters Host Mode; everyone else sees the application or its status (spec 11 §10).
    // This is navigation only: the API still checks the PROVIDER role and VERIFIED profile on every request.
    if (hostStatus === "VERIFIED") {
      storeMode("host");
      router.push(HOST_HOME);
      return;
    }
    router.push(HOST_APPLY);
  }

  const modeLabel = mode === "host" ? t("mode.toCustomer") : t("mode.toHost");
  const displayName =
    user?.firstName || user?.primaryEmailAddress?.emailAddress || t("account.account");

  const links = (
    <>
      {navItems.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
        >
          {t(item.label)}
        </Link>
      ))}
    </>
  );

  return (
    <header className="site-header">
      <Logo />

      <nav className="site-nav" aria-label={t("nav.primary")}>
        {links}
      </nav>

      <div className="site-actions">
        {!authLoaded && <span className="avatar-skeleton" aria-hidden="true" />}

        {authLoaded && !isSignedIn && (
          <>
            <Link className="nav-host-link" href={HOST_APPLY}>
              {t("cta.host")}
            </Link>
            <LanguageSwitch />
            <ThemeToggle />
            <Link className="nav-signin" href="/sign-in">
              {t("nav.signIn")}
            </Link>
            <Link className="nav-cta" href="/sign-up">
              {t("nav.getStarted")}
            </Link>
          </>
        )}

        {authLoaded && isSignedIn && (
          <>
            <Feature4NotificationsBell unread={unread} />
            <button type="button" className="mode-toggle" onClick={switchMode}>
              {modeLabel}
            </button>
            <LanguageSwitch />
            <ThemeToggle />
            {isAdmin && (
              <Link className="admin-button" href="/admin">
                {t("admin.enter")}
              </Link>
            )}
            <div className="avatar-menu">
              <button
                type="button"
                className="avatar-button"
                aria-haspopup="menu"
                aria-expanded={avatarOpen}
                aria-label={t("account.menu")}
                onClick={() => setAvatarFor(avatarOpen ? null : pathname)}
              >
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt="" width={36} height={36} />
                ) : (
                  <span aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>
                )}
              </button>
              {avatarOpen && (
                <div className="avatar-popover" role="menu">
                  <p className="avatar-name">{displayName}</p>
                  <Link role="menuitem" href={CUSTOMER_HOME}>
                    {t("account.dashboard")}
                  </Link>
                  <Link role="menuitem" href="/profile">
                    {t("account.account")}
                  </Link>
                  {hostStatus !== "NONE" && (
                    <Link
                      role="menuitem"
                      href={hostStatus === "VERIFIED" ? "/host/profile" : HOST_APPLY}
                    >
                      {t("account.hostStatus")}
                    </Link>
                  )}
                  <SignOutAction role="menuitem">{t("account.signOut")}</SignOutAction>
                </div>
              )}
            </div>
          </>
        )}

        <button
          type="button"
          className="menu-button"
          aria-expanded={sheetOpen}
          aria-controls="mobile-sheet"
          onClick={() => setSheetFor(sheetOpen ? null : pathname)}
        >
          <span className="sr-only">{sheetOpen ? t("nav.closeMenu") : t("nav.menu")}</span>
          <Icon name={sheetOpen ? "close" : "menu"} size={22} />
        </button>
      </div>

      {status === "error" && error && (
        <p className="header-error" role="alert">
          {t("account.setupError")}
        </p>
      )}

      {sheetOpen && (
        <div className="mobile-sheet" id="mobile-sheet" role="dialog" aria-label={t("nav.mobile")}>
          <div className="mobile-sheet-top">
            {isSignedIn && (
              <button type="button" className="mode-toggle" onClick={switchMode}>
                {modeLabel}
              </button>
            )}
            <LanguageSwitch />
            <ThemeToggle withLabel />
          </div>
          <nav aria-label={t("nav.mobile")}>
            {links}
            {isSignedIn && (
              <Link
                href="/notifications"
                aria-current={pathname === "/notifications" ? "page" : undefined}
              >
                {t("nav.notifications")}
                {unread > 0 ? ` (${unread})` : ""}
              </Link>
            )}
            {isSignedIn && <Link href={CUSTOMER_HOME}>{t("account.dashboard")}</Link>}
            {isSignedIn && <Link href="/profile">{t("account.account")}</Link>}
            {isSignedIn && hostStatus !== "NONE" && (
              <Link href={hostStatus === "VERIFIED" ? "/host/profile" : HOST_APPLY}>
                {t("account.hostStatus")}
              </Link>
            )}
            {isAdmin && (
              <Link className="admin-button" href="/admin">
                {t("admin.enter")}
              </Link>
            )}
            {!isSignedIn && <Link href={HOST_APPLY}>{t("cta.host")}</Link>}
            {!isSignedIn && <Link href="/sign-in">{t("nav.signIn")}</Link>}
            {!isSignedIn && (
              <Link className="nav-cta" href="/sign-up">
                {t("nav.getStarted")}
              </Link>
            )}
            {isSignedIn && <SignOutAction>{t("account.signOut")}</SignOutAction>}
          </nav>
        </div>
      )}
    </header>
  );
}
