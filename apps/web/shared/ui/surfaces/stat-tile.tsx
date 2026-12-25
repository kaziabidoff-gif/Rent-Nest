import Link from "next/link";
import type { ReactNode } from "react";
import { CountUp } from "../motion/count-up";
import { Icon, type IconName } from "../icons/icon";
import { IconBadge, type Tone } from "./icon-badge";
import "./surfaces.css";

/** A single number tile: icon, label, value. Renders a link, a plain tile, a "coming soon" tile or an error tile with Retry. */
export function StatTile({
  icon,
  label,
  value,
  href,
  tone = "sage",
  kind = "value",
  soonLabel,
  errorLabel,
  retryLabel,
  onRetry,
}: {
  icon: IconName;
  label: string;
  value?: ReactNode;
  href?: string;
  tone?: Tone;
  kind?: "value" | "loading" | "soon" | "error";
  soonLabel?: string;
  errorLabel?: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  const body = (
    <>
      <IconBadge name={icon} tone={kind === "soon" ? "soft" : tone} size={36} />
      <span className="stat-label">{label}</span>
      {kind === "loading" && <span className="skeleton stat-skeleton" aria-hidden="true" />}
      {kind === "value" && (
        <span className="stat-value">
          {typeof value === "number" ? <CountUp value={value} /> : value}
        </span>
      )}
      {kind === "soon" && <span className="stat-soon">{soonLabel}</span>}
      {kind === "error" && <span className="stat-error">{errorLabel}</span>}
      {href && kind === "value" && <Icon name="arrow" size={16} className="stat-go" />}
    </>
  );
  const cls = `stat-card tone-${kind === "soon" ? "plain" : tone}${kind !== "soon" && (tone === "sand" || tone === "forest") ? " hydro" : ""}${kind !== "soon" && tone === "soft" ? " glass-frost hydro hydro-sheer" : ""}${kind !== "soon" && tone === "sage" ? " glass-clear hydro hydro-sheer hydro-flip" : ""}`;
  if (kind === "error")
    return (
      <div className={`${cls} is-error`}>
        {body}
        <button type="button" className="stat-retry" onClick={onRetry}>
          {retryLabel}
        </button>
      </div>
    );
  if (kind === "soon")
    return (
      <div className={`${cls} is-soon`} aria-disabled="true">
        {body}
      </div>
    );
  if (href && kind === "value")
    return (
      <Link className={`${cls} is-link`} href={href}>
        {body}
      </Link>
    );
  return <div className={cls}>{body}</div>;
}
