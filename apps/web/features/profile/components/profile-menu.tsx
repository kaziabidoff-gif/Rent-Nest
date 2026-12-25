"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { AccountLinks } from "../../shell/account-links";
import { HostSwitch } from "../../shell/host-switch";
import { LanguageSwitch } from "../../shell/language-switch";
import { ThemeToggle } from "../../shell/theme-toggle";
import { useAppUser } from "../../shell/use-app-user";
import "./profile-menu.css";

/** Saved, settings and the rest, which on a phone live under the Profile tab. */
export function ProfileMenu() {
  const { t } = useT();
  const { authLoaded, isSignedIn } = useAppUser();
  if (!authLoaded) return null;
  return (
    <nav className="profile-menu" aria-label={t("account.menu")}>
      <div className="profile-menu-settings">
        <HostSwitch />
        <LanguageSwitch />
        <ThemeToggle withLabel />
      </div>
      {isSignedIn ? (
        <AccountLinks />
      ) : (
        <Link href="/sign-in?redirect_url=/profile">{t("nav.signIn")}</Link>
      )}
    </nav>
  );
}
