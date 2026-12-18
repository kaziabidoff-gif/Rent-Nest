"use client";

import { ComingSoonPage } from "../../../components/ui/states";
import { useT } from "../../../lib/i18n/provider";

export default function HostExperiencesPage() {
  const { t } = useT();
  return <ComingSoonPage title={t("tab.experiences")} />;
}
