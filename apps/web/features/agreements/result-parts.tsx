"use client";

import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import type { Severity } from "./agreements.api";

const SEVERITY_ICON = { HIGH: "alert", MEDIUM: "info", LOW: "check" } as const;

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="agr-copy"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        });
      }}
    >
      {done ? t("agr.copied") : (label ?? t("agr.copy"))}
    </button>
  );
}

export function SeverityChip({ severity }: { severity: Severity }) {
  const { t } = useT();
  return (
    <span className={`agr-chip sev-${severity}`}>
      <Icon name={SEVERITY_ICON[severity]} size={14} />
      {t(`agr.sev.${severity}` as never)}
    </span>
  );
}
