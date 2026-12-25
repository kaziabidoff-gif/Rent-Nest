import type { ReactNode } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../icons/icon";
import { Card } from "./card";
import type { Tone } from "./icon-badge";
import { IconBadge } from "./icon-badge";

/** A titled dashboard section as one card: icon, heading, optional right-hand action, then content. */
export function SectionCard({
  id,
  title,
  icon,
  tone = "plain",
  className = "",
  action,
  children,
}: {
  id: string;
  title: string;
  icon?: IconName;
  tone?: Tone;
  className?: string;
  action?: { label: string; href: string } | ReactNode;
  children: ReactNode;
}) {
  const link = action && typeof action === "object" && "href" in action ? action : null;
  return (
    <Card as="section" tone={tone} className={`section-card${className ? ` ${className}` : ""}`}>
      <header className="section-card-head">
        <h2 id={id}>
          {icon && <IconBadge name={icon} tone={tone === "plain" ? "soft" : tone} size={36} />}
          <span>{title}</span>
        </h2>
        {link ? (
          <Link className="section-card-link" href={link.href}>
            {link.label}
            <Icon name="arrow" size={16} />
          </Link>
        ) : (
          (action as ReactNode)
        )}
      </header>
      <div className="section-card-body">{children}</div>
    </Card>
  );
}
