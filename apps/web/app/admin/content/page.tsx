"use client";

import { useT } from "../../../shared/i18n/provider";
import { PageHead } from "../../../features/admin/components/admin-ui";

export default function AdminContentPage() {
  const { t } = useT();
  return (
    <>
      <PageHead eyebrow="Admin" title="Content" />
      <div className="admin-soon-card"><strong>{t("card.soon")}</strong><p>{t("soon.body")}</p></div>
    </>
  );
}
