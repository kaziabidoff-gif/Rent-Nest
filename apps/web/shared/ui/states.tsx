"use client";

import Link from "next/link";
import { useT } from "../i18n/provider";
import { IconBadge } from "./surfaces/icon-badge";

/** Pulsing shimmer block for loading content. Decorative: pair with a labelled container. */
export function Skeleton({
  height = 20,
  width = "100%",
}: {
  height?: number;
  width?: number | string;
}) {
  return <span className="skeleton" aria-hidden="true" style={{ height, width }} />;
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="state-box glass-clear hydro hydro-sheer">
      <IconBadge name="compass" tone="soft" />
      <h3>{title}</h3>
      {body && <p className="muted">{body}</p>}
      {action && (
        <Link className="button" href={action.href}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const { t } = useT();
  return (
    <div className="state-box glass-clear hydro hydro-sheer" role="alert">
      <IconBadge name="alert" tone="sand" />
      <h3>{message ?? t("state.error")}</h3>
      {onRetry && (
        <button type="button" className="button secondary" onClick={onRetry}>
          {t("state.retry")}
        </button>
      )}
    </div>
  );
}

/** Placeholder page for sections that have no backend yet (spec 11 §7.4). */
export function ComingSoonPage({ title }: { title: string }) {
  const { t } = useT();
  return (
    <main className="soon-page">
      <h2>{title}</h2>
      <div className="state-box glass-clear hydro hydro-sheer">
        <IconBadge name="clock" tone="soft" />
        <h3>{t("card.soon")}</h3>
        <p className="muted">{t("soon.body")}</p>
      </div>
    </main>
  );
}
