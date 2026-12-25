"use client";

import { useT } from "@/shared/i18n/provider";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { useLocationSearch } from "../map/explore/use-location-search";
import { type Point } from "./explore-items";

/** A null label means it is the person's own position. */
export type Origin = { point: Point; label: string | null };

/** Where the distances are counted from: the person's own position, or a place they pick. */
export function ExplorePlaceSearch({
  onChoose,
  onUseMine,
}: {
  onChoose: (origin: Origin) => void;
  onUseMine: () => void;
}) {
  const { t } = useT();
  const search = useLocationSearch();
  return (
    <div className="explore-place-search">
      <input
        aria-label={t("explore.placeSearch")}
        placeholder={t("explore.placeSearch")}
        value={search.location}
        onChange={(event) => search.type(event.target.value)}
        autoFocus
      />
      <button type="button" onClick={onUseMine}>
        <SymbolIcon name="locationArrow" size={18} />
        {t("explore.useMine")}
      </button>
      {search.results.map((result) => (
        <button
          type="button"
          key={result.id}
          onClick={() => {
            search.choose(result);
            onChoose({
              point: { lat: result.latitude, lng: result.longitude },
              label: result.label,
            });
          }}
        >
          {result.label}
        </button>
      ))}
      {search.notice && <p role="status">{search.notice}</p>}
    </div>
  );
}
