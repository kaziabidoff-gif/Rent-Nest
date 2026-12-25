import type { ReactNode } from "react";
import "./painted.css";

/** The painted band from the design. Put a glass or solid panel inside; never text straight on it. */
export function Painted({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`painted ${className}`.trim()}>{children}</div>;
}
