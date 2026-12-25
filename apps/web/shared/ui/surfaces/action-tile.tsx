import Link from "next/link";
import { Icon, type IconName } from "../icons/icon";
import { IconBadge, type Tone } from "./icon-badge";
import "./surfaces.css";

/** Square-ish category/action tile: icon, label and an optional hint. Disabled tiles show a dashed "coming soon" outline and are not links. */
export function ActionTile({
  icon,
  label,
  href,
  tone = "soft",
  hint,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  href?: string;
  tone?: Tone;
  hint?: string;
  disabled?: boolean;
}) {
  const body = (
    <>
      <IconBadge name={icon} tone={disabled ? "plain" : tone} size={44} />
      <span className="tile-label">{label}</span>
      {hint && <span className="tile-hint">{hint}</span>}
      {!disabled && <Icon name="arrow" size={16} className="tile-go" />}
    </>
  );
  if (disabled || !href)
    return (
      <div className="action-tile is-disabled" aria-disabled="true">
        {body}
      </div>
    );
  return (
    <Link className={`action-tile tone-${tone}`} href={href}>
      {body}
    </Link>
  );
}
