import type { ElementType, ReactNode } from "react";
import type { Tone } from "./icon-badge";
import "./surfaces.css";

/**
 * Base card. `tone` only names the icon colour of what sits inside; the card itself is plain.
 */
export function Card({
  as,
  tone = "plain",
  interactive = false,
  className = "",
  children,
}: {
  as?: ElementType;
  tone?: Tone;
  interactive?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const Tag = as ?? "div";
  return (
    <Tag
      className={`ui-card tone-${tone}${interactive ? " is-interactive" : ""}${className ? ` ${className}` : ""}`}
    >
      {children}
    </Tag>
  );
}
