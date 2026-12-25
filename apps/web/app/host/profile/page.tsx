"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { ErrorState, Skeleton } from "../../../shared/ui/states";
import { hostApi, type HostApplication } from "../../../features/host/api";
import { useT } from "../../../shared/i18n/provider";

/** Host profile: status and the application summary the admin approved. */
export default function HostProfilePage() {
  const { t } = useT();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [data, setData] = useState<HostApplication | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let alive = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("no token");
        const result = await hostApi.application(token);
        if (alive) setData(result);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isLoaded, isSignedIn, getToken]);

  if (failed) return <ErrorState onRetry={() => window.location.reload()} />;
  if (!data) return <Skeleton height={160} />;
  const application = data.application;
  return (
    <main className="apply-card">
      <h2>{t("host.profile.title")}</h2>
      <p>{t("host.profile.verified")}</p>
      {application && (
        <dl className="apply-summary-list">
          <dt>{t("host.profile.types")}</dt>
          <dd>
            {application.hostingTypes.map((type) => t(`apply.type.${type}`)).join(", ") || "—"}
          </dd>
          <dt>{t("host.profile.where")}</dt>
          <dd>{[application.area, application.city].filter(Boolean).join(", ") || "—"}</dd>
          <dt>{t("host.profile.bio")}</dt>
          <dd>{application.bio ?? "—"}</dd>
        </dl>
      )}
    </main>
  );
}
