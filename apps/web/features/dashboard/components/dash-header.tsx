"use client";

import { useT } from "../../../shared/i18n/provider";
import type { Mode } from "../../../shared/mode";
import { Icon } from "../../../shared/ui/icons/icon";

/** Greeting and mode chip at the top of a dashboard. */
export function DashHeader({ mode, name }: { mode: Mode; name: string }) {
  const { t } = useT();
  return (
    <header className="dash-head">
      <h1>{t(mode === "host" ? "dash.host.greet" : "dash.greet", { name })}</h1>
      <span className={`mode-chip ${mode}`}>
        <Icon name={mode === "host" ? "key" : "compass"} size={16} />
        {t(mode === "host" ? "mode.host" : "mode.customer")}
      </span>
    </header>
  );
}
