"use client";
import { COPY, type CategoryInfo } from "@/features/neighbourhood/neighbourhood.api";
import { glyphFor } from "./category-icons";
import { FACILITY_MIN_ZOOM } from "./use-facilities";

type Props = {
  categories: CategoryInfo[];
  enabled: Set<string>;
  onToggle: (id: string) => void;
  onSetAll: (on: boolean) => void;
  zoom: number;
  loading: boolean;
  message: string | null;
  stale: boolean;
  truncated: boolean;
  loaded: boolean;
  count: number;
  onRetry: () => void;
};

export function FacilityControls({
  categories,
  enabled,
  onToggle,
  onSetAll,
  zoom,
  loading,
  message,
  stale,
  truncated,
  loaded,
  count,
  onRetry,
}: Props) {
  const allOn = enabled.size === categories.length;
  let status: string | null = null;
  if (enabled.size === 0) status = "Nearby places are hidden.";
  else if (zoom < FACILITY_MIN_ZOOM) status = COPY.zoomIn;
  else if (loading) status = "Loading nearby places…";
  else if (loaded && count === 0 && !message) status = COPY.noPlaces;
  else if (truncated) status = COPY.truncated;
  else if (stale) status = "Showing saved data";

  return (
    <div className="facility-controls">
      <div className="facility-toggles" role="group" aria-label="Nearby place categories">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={enabled.has(category.id)}
            onClick={() => onToggle(category.id)}
          >
            <span aria-hidden="true">{glyphFor(category.id)}</span> {category.label}
          </button>
        ))}
        <button type="button" className="facility-all" onClick={() => onSetAll(!allOn)}>
          {allOn ? "Hide all" : "Show all"}
        </button>
      </div>
      <p className="facility-status" role="status">
        {loading && <span className="facility-spinner" aria-hidden="true" />}
        {status}
        {message && (
          <>
            {status ? " " : ""}
            {message}{" "}
            <button type="button" className="facility-retry" onClick={onRetry}>
              Retry
            </button>
          </>
        )}
      </p>
    </div>
  );
}
