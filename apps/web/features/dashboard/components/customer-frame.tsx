"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { DictKey } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import type { SymbolName } from "@/shared/ui/icons/symbol-icon";
import { SideNav } from "@/shared/ui/side-nav/side-nav";
import { Skeleton } from "@/shared/ui/states/states";
import "../dashboard.css";
import "./dashboard-frame.css";

export const GUEST_SECTIONS: Array<{ href: string; label: DictKey; icon: SymbolName }> = [
  { href: "/dashboard", label: "account.dashboard", icon: "today" },
  { href: "/dashboard/saved", label: "tab.saved", icon: "heart" },
  { href: "/dashboard/bookings", label: "tab.bookings", icon: "bookings" },
  { href: "/dashboard/inbox", label: "tab.inbox", icon: "inbox" },
  { href: "/dashboard/visits", label: "tab.visits", icon: "calendar" },
  { href: "/dashboard/inquiries", label: "tab.inquiries", icon: "send" },
  { href: "/dashboard/reminders", label: "tab.reminders", icon: "bell" },
  { href: "/dashboard/agreements", label: "tab.agreements", icon: "agreement" },
  { href: "/dashboard/reviews", label: "tab.reviews", icon: "star" },
  { href: "/dashboard/profile", label: "tab.profile", icon: "person" },
];

/** The guest's signed-in pages, with the same side menu as the host's. */
export function CustomerFrame({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn)
      router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
  }, [isLoaded, isSignedIn, router, pathname]);

  if (!isLoaded || !isSignedIn)
    return (
      <div className="side-main">
        <Skeleton height={36} width={280} />
      </div>
    );

  const items = GUEST_SECTIONS.map((section) => ({
    href: section.href,
    label: t(section.label),
    icon: section.icon,
    active:
      section.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname === section.href || pathname.startsWith(`${section.href}/`),
  }));

  return (
    <div className="side-layout">
      <SideNav items={items} label={t("side.nav")} />
      <div className="side-main">{children}</div>
    </div>
  );
}
