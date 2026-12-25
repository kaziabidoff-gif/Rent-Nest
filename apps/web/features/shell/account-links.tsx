"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { CUSTOMER_HOME, HOST_APPLY, HOST_HOME } from "@/shared/mode";
import { openAssistant } from "../chatbot/open-assistant";
import { SignOutAction } from "./sign-out-button";
import { useAppUser, useUnreadCount } from "./use-app-user";

/** Everything about the signed-in person: the header menu and the Profile page show the same list. */
export function AccountLinks({ role }: { role?: "menuitem" }) {
  const { t } = useT();
  const { isSignedIn, appUser, status } = useAppUser();
  const unread = useUnreadCount(isSignedIn && status === "ready", "account-menu");
  const hostStatus = appUser?.hostStatus ?? "NONE";
  const isAdmin = Boolean(appUser?.roles.includes("ADMIN"));
  return (
    <>
      <Link role={role} href="/dashboard/saved">
        <SymbolIcon name="heart" size={20} />
        {t("shell.saved")}
      </Link>
      <Link role={role} href="/profile">
        <SymbolIcon name="person" size={20} />
        {t("shell.details")}
      </Link>
      <Link role={role} href="/notifications">
        <SymbolIcon name="bell" size={20} />
        {t("nav.notifications")}
        {unread > 0 && <span className="menu-count">{unread}</span>}
      </Link>
      <hr />
      <Link role={role} href="/dashboard/agreements">
        <SymbolIcon name="agreement" size={20} />
        {t("shell.agreement")}
      </Link>
      <Link role={role} href={CUSTOMER_HOME}>
        <SymbolIcon name="today" size={20} />
        {t("account.dashboard")}
      </Link>
      {hostStatus === "VERIFIED" && (
        <Link role={role} href={HOST_HOME}>
          <SymbolIcon name="today" size={20} />
          {t("account.hostDashboard")}
        </Link>
      )}
      {hostStatus !== "NONE" && (
        <Link role={role} href={hostStatus === "VERIFIED" ? "/host/profile" : HOST_APPLY}>
          <SymbolIcon name="storefront" size={20} />
          {t("account.hostStatus")}
        </Link>
      )}
      {isAdmin && (
        <Link role={role} href="/admin">
          <SymbolIcon name="shield" size={20} />
          {t("admin.enter")}
        </Link>
      )}
      <button type="button" role={role} onClick={() => openAssistant()}>
        <SymbolIcon name="assistant" size={20} />
        {t("ask.ai")}
      </button>
      <hr />
      <SignOutAction role={role}>
        <SymbolIcon name="signOut" size={20} />
        {t("account.signOut")}
      </SignOutAction>
    </>
  );
}
