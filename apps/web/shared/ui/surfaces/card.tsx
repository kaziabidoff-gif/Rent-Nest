import type { ElementType, ReactNode } from "react";
import type { Tone } from "./icon-badge";
import "./surfaces.css";
import "./hydro.css";

/**
 * Base card. `tone` adds the soft painted wash (watercolour-style tint made of brand-colour gradients);
 * `plain` is a clean White card. Content never overflows: the card clips and its children can shrink.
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
