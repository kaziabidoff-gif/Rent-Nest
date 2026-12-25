"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageSwitch } from "@/features/shell/language-switch";
import { ThemeToggle } from "@/features/shell/theme-toggle";
import { useT } from "@/shared/i18n/provider";
import { LogoMark } from "@/shared/ui/brand/logo";
import { homeForMode, useStoredMode } from "@/shared/mode";
import { ADMIN_GROUPS, isAdminPage } from "./admin-nav";
import { useAdminCounts } from "./use-admin-counts";

/** The admin side menu. A group with more than one page lists them while it is open. */
export function AdminMenu() {
  const { t } = useT();
  const pathname = usePathname();
  const counts = useAdminCounts();
  const mode = useStoredMode();

  return (
    <nav className="admin-nav" aria-label="Admin sections">
      <Link className="admin-brand" href="/listings">
        <LogoMark size={38} />
        {t("admin.enter")}
      </Link>
      <div className="admin-groups">
        {ADMIN_GROUPS.map((group) => {
          const open = group.pages.some((page) => isAdminPage(page, pathname));
          const count = group.count ? counts?.[group.count] : undefined;
          return (
            <div key={group.label} className={open ? "admin-group is-open" : "admin-group"}>
              <Link
                className="admin-group-link"
                href={group.pages[0]!.href}
                aria-current={open ? "page" : undefined}
              >
                <span>{group.label}</span>
                <span>{count || ""}</span>
              </Link>
              {/* The dashboard keeps the menu as drawn; its links to these pages sit under the table. */}
              {open && pathname !== "/admin" && group.pages.length > 1 && (
                <div className="admin-pages">
                  {group.pages.map((page) => (
                    <Link
                      key={page.href}
                      href={page.href}
                      aria-current={isAdminPage(page, pathname) ? "page" : undefined}
                    >
                      {page.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="admin-nav-foot">
        <ThemeToggle withLabel />
        <LanguageSwitch />
        <Link href={homeForMode(mode)}>{t("admin.exit")}</Link>
      </div>
    </nav>
  );
}
