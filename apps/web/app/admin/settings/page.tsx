"use client";

import { useT } from "../../../lib/i18n/provider";
import { PageHead } from "../components/admin-ui";

export default function AdminSettingsPage() {
  const { t } = useT();
  return (
    <>
      <PageHead eyebrow="Admin" title="Settings" />
      <div className="admin-soon-card"><strong>{t("card.soon")}</strong><p>{t("soon.body")}</p></div>
    </>
  );
}
