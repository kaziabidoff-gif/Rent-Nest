import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "@/shared/i18n/provider";
import { CUSTOMER_HOME, HOST_APPLY } from "@/shared/mode";
import { LanguageSwitch } from "./language-switch";
import { SignOutAction } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";

/** The menu that replaces the header links on a phone. */
export function MobileSheet({
  links,
  pathname,
  isSignedIn,
  isAdmin,
  hostStatus,
  unread,
  modeLabel,
  onSwitchMode,
}: {
  links: ReactNode;
  pathname: string;
  isSignedIn: boolean | undefined;
  isAdmin: boolean;
  hostStatus: string;
  unread: number;
  modeLabel: string;
  onSwitchMode: () => void;
}) {
  const { t } = useT();

  return (
    <div className="mobile-sheet" id="mobile-sheet" role="dialog" aria-label={t("nav.mobile")}>
      <div className="mobile-sheet-top">
        {isSignedIn && (
          <button type="button" className="mode-toggle" onClick={onSwitchMode}>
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
  );
}
