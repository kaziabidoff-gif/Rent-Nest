import type { ReactNode } from "react";
import "./chips.css";

export function Chip({
  pressed,
  onToggle,
  className = "",
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`chip ${className}`.trim()}
      aria-pressed={pressed}
      onClick={onToggle}
    >
      {children}
    </button>
  );
}
