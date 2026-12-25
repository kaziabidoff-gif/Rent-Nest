import { API_BASE_URL } from "../../shared/api/client";

export type Locale = "en" | "bn";

export type InsightPlace = {
  id: string;
  name: string | null;
  nameBn: string | null;
  category: string;
  subtype: string;
  subtypeLabel: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  walkingMinutes: number;
  address: string | null;
};

export type InsightCategory = {
  id: string;
  label: string;
  labelBn: string;
  count: number;
  nearestMeters: number | null;
  places: InsightPlace[];
};

export type InsightSource = { name: string; attribution: string; note: string };

export type ListingInsights =
  | {
      status: "no_location";
      listingId: string;
      radiusMeters: number;
      categories: [];
      source: InsightSource;
    }
  | {
      status: "ok";
      listingId: string;
      radiusMeters: number;
      origin: { latitude: number; longitude: number; approximate: boolean };
      travel: {
        mode: "walking";
        speedMetersPerMinute: number;
        routeFactor: number;
        isEstimate: boolean;
      };
      categories: InsightCategory[];
      source: InsightSource;
      fetchedAt: string;
      stale: boolean;
    };

export type CategoryInfo = {
  id: string;
  label: string;
  labelBn: string;
  order: number;
  defaultEnabled: boolean;
};

export type Facility = {
  id: string;
  source: "openstreetmap";
  sourceId: string;
  name: string | null;
  nameBn: string | null;
  category: string;
  subtype: string;
  subtypeLabel: string;
  latitude: number;
  longitude: number;
  address: string | null;
  distanceMeters: number | null;
  walkingMinutes: number | null;
};

export type FacilityResponse = {
  items: Facility[];
  truncated: boolean;
  attribution: string;
  fetchedAt: string;
  stale: boolean;
};

export class NeighbourhoodError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }
}

/** UI strings in one place so they can be translated later. */
export const COPY = {
  title: "Neighbourhood",
  footer:
    "Based on OpenStreetMap. Data may be incomplete. Times are walking estimates (~5 km/h) from the listing's approximate location.",
  noLocation: "Location not available for this listing.",
  none: "None found in OpenStreetMap",
  error: "Nearby places could not be loaded.",
  stale: "Showing saved data.",
  zoomIn: "Zoom in to see nearby places",
  noPlaces: "No places found here in OpenStreetMap. Data may be incomplete.",
  truncated: "Many places here. Zoom in to see more.",
  rateLimited: "Too many requests, try again shortly.",
  copyrightUrl: "https://www.openstreetmap.org/copyright",
};

// ---- Pure helpers (kept small so they can be unit tested when a runner is added) ----

export function formatDistance(meters: number): string {
  return meters >= 1000 ? `~${(meters / 1000).toFixed(1)} km` : `~${meters} m`;
}

export function formatWalk(minutes: number): string {
  return `~${minutes} min walk`;
}

export function placeName(
  place: Pick<InsightPlace, "name" | "nameBn" | "subtypeLabel">,
  locale: Locale = "en",
): string {
  const fallback = `Unnamed ${place.subtypeLabel.toLowerCase()}`;
  return locale === "bn"
    ? (place.nameBn ?? place.name ?? fallback)
    : (place.name ?? place.nameBn ?? fallback);
}

/** Bangla name shown as secondary text in English mode only when both names exist and differ. */
export function secondaryName(
  place: Pick<InsightPlace, "name" | "nameBn">,
  locale: Locale = "en",
): string | null {
  return locale === "en" && place.name && place.nameBn && place.name !== place.nameBn
    ? place.nameBn
    : null;
}

export function categoryLabel(
  category: { label: string; labelBn: string },
  locale: Locale = "en",
): string {
  return locale === "bn" ? category.labelBn : category.label;
}

// ---- API client ----

async function readError(response: Response, fallbackCode: string): Promise<NeighbourhoodError> {
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string };
  } | null;
  const retry = Number(response.headers.get("Retry-After"));
  return new NeighbourhoodError(
    response.status,
    body?.error?.code ?? fallbackCode,
    body?.error?.message ?? COPY.error,
    Number.isFinite(retry) && retry > 0 ? retry : null,
  );
}

export async function getListingInsights(
  id: string,
  options: {
    radius?: number;
    categories?: string[];
    signal?: AbortSignal;
    revalidate?: number;
  } = {},
): Promise<ListingInsights> {
  const params = new URLSearchParams();
  if (options.radius) params.set("radius", String(options.radius));
  if (options.categories?.length) params.set("categories", options.categories.join(","));
  const query = params.size ? `?${params}` : "";
  const response = await fetch(
    `${API_BASE_URL}/api/v1/listings/${encodeURIComponent(id)}/insights${query}`,
    {
      signal: options.signal,
      ...(options.revalidate
        ? { next: { revalidate: options.revalidate } }
        : { cache: "no-store" as const }),
    },
  );
  if (!response.ok) throw await readError(response, "INSIGHTS_UNAVAILABLE");
  return ((await response.json()) as { data: ListingInsights }).data;
}

export async function getNeighbourhoodCategories(signal?: AbortSignal): Promise<CategoryInfo[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/neighbourhood/categories`, { signal });
  if (!response.ok) throw await readError(response, "CATEGORIES_UNAVAILABLE");
  return ((await response.json()) as { data: CategoryInfo[] }).data;
}

export async function getFacilities(
  params: {
    north: number;
    south: number;
    east: number;
    west: number;
    categories: string[];
    origin?: { latitude: number; longitude: number };
  },
  signal?: AbortSignal,
): Promise<FacilityResponse> {
  const query = new URLSearchParams({
    north: String(params.north),
    south: String(params.south),
    east: String(params.east),
    west: String(params.west),
    categories: params.categories.join(","),
  });
  if (params.origin) {
    query.set("originLat", String(params.origin.latitude));
    query.set("originLng", String(params.origin.longitude));
  }
  const response = await fetch(`${API_BASE_URL}/api/v1/map/facilities?${query}`, { signal });
  if (!response.ok) throw await readError(response, "FACILITIES_UNAVAILABLE");
  return ((await response.json()) as { data: FacilityResponse }).data;
}
