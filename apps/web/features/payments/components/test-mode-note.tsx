"use client";

import { useT } from "../../../shared/i18n/provider";

/** Payments are test mode only, so every screen that shows one says so. */
export function TestModeNote() {
  const { t } = useT();
  return (
    <p className="muted" role="note">
      {t("pay.testNote")}
    </p>
  );
}
