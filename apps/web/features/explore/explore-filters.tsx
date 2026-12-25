"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Button } from "@/shared/ui/button/button";
import { Chip } from "@/shared/ui/chips/chip";
import { Dialog } from "@/shared/ui/dialog/dialog";
import { CATEGORY_LABELS } from "../listings/listing-format";
import { type Amenity, type Listing } from "../listings/listings.types";
import { getMapListings } from "../map/map.api";
import {
  applyTravelTime,
  kindOf,
  withinDistance,
  type KindFilter,
  type Point,
} from "./explore-items";
import { money } from "./explore-labels";
import { DEFAULT_MINUTES, DISTANCE_LIMITS, exploreHref, PRICE_LIMITS } from "./explore-query";
import { TravelFields } from "./explore-travel";

const EXTRA_FIELDS = ["minPrice", "minCapacity", "bedrooms"] as const;
const EXTRA_LABELS = {
  minPrice: "explore.minPrice",
  minCapacity: "explore.minGuests",
  bedrooms: "explore.bedrooms",
} as const;

type Draft = Record<string, string>;

/** The journey times already worked out, and the place and way they were worked out for. */
export type KnownTravel = { key: string; minutesById: Map<string, number> } | null;

export function travelKey(to: string | undefined, by: string | undefined): string {
  return `${to ?? ""}|${by || "TRANSIT"}`;
}

function draftFrom(query: string): Draft {
  return Object.fromEntries(new URLSearchParams(query));
}

function listOf(value: string | undefined): string[] {
  return value ? value.split(",") : [];
}

export function ExploreFilters({
  query,
  amenities,
  origin,
  kind,
  travel,
  onClose,
}: {
  query: string;
  amenities: Amenity[];
  origin: Point | null;
  kind: KindFilter;
  travel: KnownTravel;
  onClose: () => void;
}) {
  const { t, lang } = useT();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(query));
  const count = useMatchCount(draft, origin, kind, travel);

  const set = (key: string, value: string | number | null) =>
    setDraft((current) => ({ ...current, [key]: value === null ? "" : String(value) }));

  function toggleInList(key: string, value: string) {
    const list = listOf(draft[key]);
    const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
    set(key, next.join(","));
  }

  function apply() {
    const hasPlace = Boolean(draft.commute?.trim());
    router.push(exploreHref("", { ...draft, by: hasPlace ? draft.by || "TRANSIT" : "" }));
    onClose();
  }

  function clear() {
    router.push("/listings");
    onClose();
  }

  const pill = (pressed: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      key={label}
      className="explore-pill"
      aria-pressed={pressed}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <Dialog
      className="explore-filter-sheet"
      title={t("explore.filters")}
      closeLabel={t("explore.close")}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={clear}>
            {t("explore.clear")}
          </Button>
          <Button onClick={apply}>
            {count === null
              ? t("explore.showPlain")
              : t("explore.show", { n: formatNumber(lang, count) })}
          </Button>
        </>
      }
    >
      <h3>{t("explore.travel")}</h3>
      <p className="filter-note">{t("explore.travelNote")}</p>
      <TravelFields
        value={draft}
        onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
      />

      <h3>{t("explore.price")}</h3>
      <div className="filter-pills">
        {pill(!draft.maxPrice, t("explore.anyPrice"), () => set("maxPrice", null))}
        {PRICE_LIMITS.map((price) =>
          pill(Number(draft.maxPrice) === price, money(price, lang), () => set("maxPrice", price)),
        )}
      </div>

      <h3>{t("explore.distance")}</h3>
      <div className="filter-pills">
        {pill(!draft.within, t("explore.anyDistance"), () => set("within", null))}
        {DISTANCE_LIMITS.map((kilometres) =>
          pill(
            Number(draft.within) === kilometres,
            t("explore.km", { n: formatNumber(lang, kilometres) }),
            () => set("within", kilometres),
          ),
        )}
      </div>
      {!origin && draft.within && <p className="filter-note">{t("explore.distanceNeedsPlace")}</p>}

      <details className="filter-more">
        <summary>{t("explore.moreFilters")}</summary>
        <h3>{t("explore.category")}</h3>
        <div className="chip-row">
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <Chip
              key={value}
              pressed={listOf(draft.category).includes(value)}
              onToggle={() => toggleInList("category", value)}
            >
              {label}
            </Chip>
          ))}
        </div>
        {amenities.length > 0 && (
          <>
            <h3>{t("explore.facilities")}</h3>
            <div className="chip-row">
              {amenities.map((amenity) => (
                <Chip
                  key={amenity.id}
                  pressed={listOf(draft.amenities).includes(amenity.id)}
                  onToggle={() => toggleInList("amenities", amenity.id)}
                >
                  {amenity.name}
                </Chip>
              ))}
            </div>
          </>
        )}
        {EXTRA_FIELDS.map((field) => (
          <label className="field" key={field}>
            {t(EXTRA_LABELS[field])}
            <input
              type="number"
              min="0"
              inputMode="numeric"
              value={draft[field] ?? ""}
              onChange={(event) => set(field, event.target.value)}
            />
          </label>
        ))}
      </details>
    </Dialog>
  );
}

/**
 * How many places the chosen filters would show, counted by the API. The travel time limit is only
 * counted when the journeys to that place have already been worked out.
 */
function useMatchCount(
  draft: Draft,
  origin: Point | null,
  kind: KindFilter,
  travel: KnownTravel,
): number | null {
  const [found, setFound] = useState<{ key: string; listings: Listing[] } | null>(null);
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(draft)) {
    if (value && !["commute", "by", "minutes", "within", "view", "type", "page"].includes(key))
      search.set(key, value);
  }
  const query = search.toString();

  useEffect(() => {
    const timer = setTimeout(() => {
      getMapListings(query)
        .then((listings) => setFound({ key: query, listings }))
        .catch(() => undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  if (found?.key !== query) return null;
  const known = travel && travel.key === travelKey(draft.commute, draft.by);
  const reachable = applyTravelTime(
    withinDistance(found.listings, origin, Number(draft.within) || null),
    known ? travel.minutesById : null,
    Number(draft.minutes) || DEFAULT_MINUTES,
  );
  return kind === "all"
    ? reachable.length
    : reachable.filter((listing) => kindOf(listing) === kind).length;
}
