"use client";

import { useEffect, useRef } from "react";
import { useT } from "@/shared/i18n/provider";
import { IconButton } from "@/shared/ui/button/icon-button";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";

export type SheetTarget = "book" | "visit" | "message";

const SHEET_ANCHORS = { visit: "#visit-request", message: "#message-owner" } as const;

/**
 * The booking card. A computer keeps it beside the page; a phone opens the same element as a sheet from the
 * bottom bar, so nothing the person has chosen is lost.
 */
export function BookingCard({
  target,
  onClose,
  children,
}: {
  /** Which part a phone asked for, or null while the sheet is shut. */
  target: SheetTarget | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || !target) return;
    element.showModal();
    if (target === "book") element.scrollTop = 0;
    else element.querySelector(SHEET_ANCHORS[target])?.scrollIntoView({ block: "start" });
    return () => element.close();
  }, [target]);

  // A sheet left open while the window grows would stay on top of the computer layout.
  useEffect(() => {
    if (!target) return;
    const wide = window.matchMedia("(min-width: 901px)");
    const shut = () => wide.matches && onClose();
    wide.addEventListener("change", shut);
    return () => wide.removeEventListener("change", shut);
  }, [target, onClose]);

  return (
    <dialog
      ref={dialog}
      className="listing-card-box"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <IconButton label={t("page.close")} className="listing-card-close" onClick={onClose}>
        <SymbolIcon name="close" />
      </IconButton>
      {children}
    </dialog>
  );
}
