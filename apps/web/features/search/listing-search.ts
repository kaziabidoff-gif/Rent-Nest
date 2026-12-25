/**
 * URL <-> API helpers for the /listings search page (Module 2).
 *
 * The browse page keeps every filter in the URL so results can be shared, bookmarked and used without
 * JavaScript. Multi-value filters may arrive as repeated parameters (checkboxes) or a comma list
 * (dashboard tiles); both are normalized to a comma list, which is what the API accepts.
 */

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Single-value filters forwarded to GET /api/v1/listings. */
export const SINGLE_FILTERS = [
  "q",
  "city",
  "area",
  "type",
  "minPrice",
  "maxPrice",
  "minCapacity",
  "bedrooms",
  "sort",
  "propertyType",
  "day",
] as const;
/** Multi-value filters (repeated or comma-separated). */
export const MULTI_FILTERS = ["category", "amenities"] as const;
/** Filters that live in the "More filters" drawer (used for its badge and default open state). */
export const DRAWER_FILTERS = [
  "area",
  "category",
  "minPrice",
  "maxPrice",
  "minCapacity",
  "bedrooms",
  "amenities",
] as const;

export const SORT_LABELS: Record<string, string> = {
  newest: "Newest first",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
};

export const TRAVEL_MODES = {
  DRIVE: "Driving",
  TRANSIT: "Transit",
  WALK: "Walking",
  BICYCLE: "Cycling",
} as const;
export type TravelMode = keyof typeof TRAVEL_MODES;
/** "Show me homes near this place", which ranks results by journey time. */
export type Commute = { to: string; by: TravelMode };

export type NormalizedSearch = {
  single: Partial<Record<(typeof SINGLE_FILTERS)[number], string>>;
  multi: Record<(typeof MULTI_FILTERS)[number], string[]>;
  page: number;
  view: "list" | "map";
  commute: Commute | null;
};

function values(value: string | string[] | undefined): string[] {
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return [
    ...new Set(
      list
        .flatMap((item) => item.split(","))
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

export function normalizeSearch(params: RawSearchParams): NormalizedSearch {
  const single: NormalizedSearch["single"] = {};
  for (const key of SINGLE_FILTERS) {
    const value = values(params[key])[0];
    if (value) single[key] = value;
  }
  const multi = { category: values(params.category), amenities: values(params.amenities) };
  const page = Number(values(params.page)[0] ?? "1");
  return {
    single,
    multi,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    view: values(params.view)[0] === "map" ? "map" : "list",
    commute: readCommute(params),
  };
}

function readCommute(params: RawSearchParams): Commute | null {
  // Not split on commas: an address is full of them.
  const to = [params.commute].flat()[0]?.trim();
  if (!to || to.length < 2) return null;
  const by = [params.by].flat()[0] ?? "";
  return { to, by: by in TRAVEL_MODES ? (by as TravelMode) : "DRIVE" };
}

/** The same search, shown as a list or on the map. */
export function viewHref(search: NormalizedSearch, view: NormalizedSearch["view"]): string {
  const query = new URLSearchParams(toQueryString(search, 1));
  if (view === "map") query.set("view", "map");
  const text = query.toString();
  return text ? `/listings?${text}` : "/listings";
}

/** Query string for the API (and for links), optionally overriding the page. */
export function toQueryString(search: NormalizedSearch, page = search.page): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search.single)) if (value) query.set(key, value);
  for (const [key, list] of Object.entries(search.multi))
    if (list.length) query.set(key, list.join(","));
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `?${text}` : "";
}

export function activeDrawerFilterCount(search: NormalizedSearch): number {
  return DRAWER_FILTERS.filter((key) =>
    key === "category" || key === "amenities"
      ? search.multi[key].length > 0
      : Boolean(search.single[key]),
  ).length;
}

export function hasAnyFilter(search: NormalizedSearch): boolean {
  return (
    Object.keys(search.single).length > 0 ||
    search.multi.category.length > 0 ||
    search.multi.amenities.length > 0
  );
}
