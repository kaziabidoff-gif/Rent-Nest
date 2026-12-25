"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { openAssistant } from "@/features/chatbot/open-assistant";
import { useAppUser } from "@/features/shell/use-app-user";
import type { DictKey } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { HOST_APPLY, storeMode } from "@/shared/mode";
import { Button } from "@/shared/ui/button/button";
import { SymbolIcon, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import { SideNav } from "@/shared/ui/side-nav/side-nav";
import { ErrorState, Skeleton } from "@/shared/ui/states/states";
import { HostListingsProvider } from "./host-listings";
import "@/features/dashboard/components/dashboard-frame.css";

type Section = { href: string; label: DictKey; icon: SymbolName; also: string[] };

/** The five menu items. "also" lists the pages that belong under each one. */
const SECTIONS: Section[] = [
  { href: "/host", label: "shell.today", icon: "today", also: [] },
  {
    href: "/host/listings",
    label: "shell.listings",
    icon: "listings",
    also: ["/host/venues", "/host/experiences"],
  },
  { href: "/host/calendar", label: "shell.calendar", icon: "calendar", also: [] },
  { href: "/host/inbox", label: "tab.inbox", icon: "inbox", also: [] },
  { href: "/host/earnings", label: "shell.earnings", icon: "earnings", also: [] },
];

const LISTING_KINDS: Array<{ href: string; label: DictKey }> = [
  { href: "/host/listings", label: "tab.listings" },
  { href: "/host/venues", label: "tab.venues" },
  { href: "/host/experiences", label: "tab.experiences" },
];

const under = (path: string, pathname: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

function isCurrent(section: Section, pathname: string) {
  if (section.href === "/host") return pathname === "/host";
  return [section.href, ...section.also].some((path) => under(path, pathname));
}

/** Homes, venues and experiences are one "Listings" section, so they share a row of links. */
function ListingKinds({ pathname }: { pathname: string }) {
  const { t } = useT();
  if (!LISTING_KINDS.some((kind) => kind.href === pathname)) return null;
  return (
    <nav className="host-kinds" aria-label={t("host.listingKinds")}>
      {LISTING_KINDS.map((kind) => (
        <Link
          key={kind.href}
          href={kind.href}
          aria-current={kind.href === pathname ? "page" : undefined}
        >
          {t(kind.label)}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Host area guard and frame. Everyone except approved hosts is sent to the application page, and the
 * remembered mode resets. This is a convenience: the API still refuses host actions without the
 * PROVIDER role and a VERIFIED profile.
 */
export function HostFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useT();
  const { authLoaded, isSignedIn, appUser, status, refresh } = useAppUser();
  const verified = appUser?.hostStatus === "VERIFIED";

  useEffect(() => {
    if (!authLoaded) return;
    if (!isSignedIn) {
      router.replace(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
      return;
    }
    if (status === "ready" && !verified) {
      storeMode("customer");
      router.replace(HOST_APPLY);
    }
    if (status === "ready" && verified) storeMode("host");
  }, [authLoaded, isSignedIn, status, verified, router, pathname]);

  if (status === "error")
    return (
      <div className="dash">
        <ErrorState onRetry={refresh} />
      </div>
    );
  if (!authLoaded || !isSignedIn || status !== "ready" || !verified) {
    return (
      <div className="dash" role="status" aria-label={t("host.loading")}>
        <Skeleton height={36} width={280} />
      </div>
    );
  }

  const items = SECTIONS.map((section) => ({
    href: section.href,
    label: t(section.label),
    icon: section.icon,
    active: isCurrent(section, pathname),
  }));

  return (
    <HostListingsProvider>
      <div className="side-layout">
        <SideNav items={items} label={t("side.nav")} />
        <div className="side-main">
          <ListingKinds pathname={pathname} />
          {children}
        </div>
        <Button className="side-ask" onClick={() => openAssistant()}>
          <SymbolIcon name="assistant" size={20} />
          {t("ask.ai")}
        </Button>
      </div>
    </HostListingsProvider>
  );
}
