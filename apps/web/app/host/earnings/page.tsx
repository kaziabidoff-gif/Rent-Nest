"use client";

import { ComingSoonPage } from "../../../shared/ui/states";
import { useT } from "../../../shared/i18n/provider";

export default function HostEarningsPage() {
  const { t } = useT();
  return <ComingSoonPage title={t("tab.earnings")} />;
}
