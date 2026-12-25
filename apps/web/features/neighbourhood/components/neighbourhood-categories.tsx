"use client";
import { useState } from "react";
import { categoryLabel, COPY, type InsightCategory, type Locale } from "../neighbourhood.api";
import { PlaceRow } from "./place-row";

const INITIAL_ROWS = 5;

export function NeighbourhoodCategories({
  categories,
  locale = "en",
}: {
  categories: InsightCategory[];
  locale?: Locale;
}) {
  const firstWithResults =
    categories.find((category) => category.count > 0)?.id ?? categories[0]?.id ?? null;
  const [activeId, setActiveId] = useState<string | null>(firstWithResults);
  const [expanded, setExpanded] = useState(false);
  const active = categories.find((category) => category.id === activeId) ?? null;
  const rows = active ? (expanded ? active.places : active.places.slice(0, INITIAL_ROWS)) : [];

  return (
    <div>
      <div className="neighbourhood-chips" role="group" aria-label="Place categories">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={category.id === activeId}
            onClick={() => {
              setActiveId(category.id);
              setExpanded(false);
            }}
          >
            {categoryLabel(category, locale)} <b>{category.count}</b>
          </button>
        ))}
      </div>
      {active && (
        <div aria-live="polite">
          {active.count === 0 ? (
            <p className="muted">{COPY.none}</p>
          ) : (
            <>
              <ul className="place-list">
                {rows.map((place) => (
                  <PlaceRow key={place.id} place={place} locale={locale} />
                ))}
              </ul>
              {active.places.length > INITIAL_ROWS && (
                <button
                  type="button"
                  className="neighbourhood-more"
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded ? "Show fewer" : `Show all ${active.places.length}`}
                </button>
              )}
              {active.count > active.places.length && (
                <p className="muted">
                  {active.count} found; showing the nearest {active.places.length}.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
