"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { AccountLinks } from "./account-links";
import { HostSwitch } from "./host-switch";
import { LanguageSwitch } from "./language-switch";
import { ThemeToggle } from "./theme-toggle";
import { useShellMode } from "./use-shell-mode";

/** The signed-in person's picture, and the menu it opens. */
export function AccountMenu() {
  const { t } = useT();
  const pathname = usePathname();
  const { user, mode } = useShellMode();
  // The menu belongs to the page it was opened on, so navigating closes it without an effect.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const root = useRef<HTMLDivElement>(null);
  const name = user?.firstName || user?.primaryEmailAddress?.emailAddress || t("account.account");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenFor(null);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenFor(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="avatar-menu" ref={root}>
      <button
        type="button"
        className={`avatar-button is-${mode}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("account.menu")}
        onClick={() => setOpenFor(open ? null : pathname)}
      >
        {user?.hasImage ? (
          <img src={user.imageUrl} alt="" width={44} height={44} />
        ) : (
          <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        )}
      </button>
      {open && (
        <div
          className="avatar-popover"
          role="menu"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a, [role=menuitem]")) setOpenFor(null);
          }}
        >
          <div className="menu-phone-only">
            <HostSwitch />
            <LanguageSwitch />
            <ThemeToggle withLabel />
          </div>
          <AccountLinks role="menuitem" />
        </div>
      )}
    </div>
  );
}
