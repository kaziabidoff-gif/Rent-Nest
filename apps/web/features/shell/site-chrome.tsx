"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useT } from "@/shared/i18n/provider";
import { SiteFooter } from "./site-footer";
import { BottomBar } from "./bottom-bar";
import { SiteHeader } from "./site-header";

/** Public header and footer around every page except the admin frame, which has its own (spec 11 AD1). */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useT();
  const inAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  if (inAdmin) return <>{children}</>;
  return (
    <>
      <a className="skip-link" href="#content">
        {t("nav.skip")}
      </a>
      <SiteHeader />
      <div id="content" tabIndex={-1}>
        {children}
      </div>
      <SiteFooter />
      <Suspense>
        <BottomBar />
      </Suspense>
    </>
  );
}
