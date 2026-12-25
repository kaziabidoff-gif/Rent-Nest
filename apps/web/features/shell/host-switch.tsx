"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { HOST_APPLY } from "@/shared/mode";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { SegmentedTabs } from "@/shared/ui/tabs/segmented-tabs";
import { useShellMode } from "./use-shell-mode";

/** Approved hosts switch between the two sides; everyone else is invited to become a host. */
export function HostSwitch() {
  const { t } = useT();
  const { authLoaded, isSignedIn, hostStatus, mode, switchTo } = useShellMode();
  if (!authLoaded) return null;
  if (!isSignedIn || hostStatus !== "VERIFIED")
    return (
      <Link className="become-host" href={HOST_APPLY}>
        <SymbolIcon name="storefront" size={20} />
        {t("shell.becomeHost")}
      </Link>
    );
  return (
    <SegmentedTabs
      className="host-switch glass-strong"
      label={t("shell.switch")}
      selected={mode}
      onSelect={switchTo}
      segments={[
        {
          value: "customer",
          label: t("shell.customer"),
          icon: <SymbolIcon name="person" size={18} />,
        },
        { value: "host", label: t("shell.host"), icon: <SymbolIcon name="storefront" size={18} /> },
      ]}
    />
  );
}
