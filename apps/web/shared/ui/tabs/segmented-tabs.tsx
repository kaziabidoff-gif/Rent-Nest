import type { ReactNode } from "react";
import "./tabs.css";

export type Segment<Value extends string> = { value: Value; label: string; icon?: ReactNode };

export function SegmentedTabs<Value extends string>({
  label,
  segments,
  selected,
  onSelect,
  className = "",
}: {
  label: string;
  segments: Segment<Value>[];
  selected: Value;
  onSelect: (value: Value) => void;
  className?: string;
}) {
  return (
    <div className={`segmented ${className}`.trim()} role="group" aria-label={label}>
      {segments.map((segment) => (
        <button
          key={segment.value}
          type="button"
          aria-pressed={segment.value === selected}
          onClick={() => onSelect(segment.value)}
        >
          {segment.icon}
          {segment.label}
        </button>
      ))}
    </div>
  );
}
