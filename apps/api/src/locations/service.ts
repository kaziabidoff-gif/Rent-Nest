import { TtlCache } from "../lib/ttl-cache";

const ATTRIBUTION = "© OpenStreetMap contributors";
const DAY_MS = 86_400_000;
const NOMINATIM_MIN_INTERVAL_MS = 1_100; // Nominatim usage policy: at most 1 request per second.

export type LocationResult = {
  id: string;
  label: string;
  type: string;
  latitude: number;
  longitude: number;
  boundingBox: string[] | null;
};

export type FacilityCategory = "healthcare" | "education" | "transport" | "shopping" | "food" | "recreation" | "finance";

export type Facility = {
  id: string;
  source: "openstreetmap";
  sourceId: string;
  name: string;
  category: FacilityCategory;
  latitude: number;
  longitude: number;
  address: string | null;
};

export type Bounds = { north: number; south: number; east: number; west: number };

export class UpstreamUnavailableError extends Error {}

/** Overpass tag filter and the matcher used to label each returned element with its category. */
const FACILITY_CATEGORIES: Record<FacilityCategory, { filter: string; matches: (tags: Record<string, string>) => boolean }> = {
  healthcare: { filter: '"amenity"~"^(hospital|clinic|pharmacy)$"', matches: (t) => /^(hospital|clinic|pharmacy)$/.test(t.amenity ?? "") },
  education: { filter: '"amenity"~"^(school|college|university)$"', matches: (t) => /^(school|college|university)$/.test(t.amenity ?? "") },
  transport: { filter: '"highway"="bus_stop"', matches: (t) => t.highway === "bus_stop" },
  shopping: { filter: '"shop"~"^(supermarket|mall|market)$"', matches: (t) => /^(supermarket|mall|market)$/.test(t.shop ?? "") },
  food: { filter: '"amenity"~"^(restaurant|cafe)$"', matches: (t) => /^(restaurant|cafe)$/.test(t.amenity ?? "") },
  recreation: { filter: '"leisure"~"^(park|playground|fitness_centre)$"', matches: (t) => /^(park|playground|fitness_centre)$/.test(t.leisure ?? "") },
  finance: { filter: '"amenity"~"^(bank|atm)$"', matches: (t) => /^(bank|atm)$/.test(t.amenity ?? "") },
};

export function isFacilityCategory(value: string): value is FacilityCategory {
  return Object.hasOwn(FACILITY_CATEGORIES, value);
}

const locationCache = new TtlCache<LocationResult[]>(DAY_MS, 1_000);
const facilityCache = new TtlCache<{ items: Facility[]; attribution: string }>(7 * DAY_MS, 500);

let nextNominatimSlot = 0;

/** Serialises outbound Nominatim calls so this server never exceeds the provider's 1 req/s policy. */
async function waitForNominatimSlot() {
  const now = Date.now();
  const slot = Math.max(now, nextNominatimSlot);
  nextNominatimSlot = slot + NOMINATIM_MIN_INTERVAL_MS;
  if (slot - now > 5_000) throw new UpstreamUnavailableError("Geocoding queue is full");
  if (slot > now) await new Promise((resolve) => setTimeout(resolve, slot - now));
}

export async function searchLocations(query: string): Promise<LocationResult[]> {
  const key = query.toLowerCase();
  const cached = locationCache.get(key);
  if (cached) return cached;

  await waitForNominatimSlot();
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`, {
    headers: { "User-Agent": process.env.GEOCODING_USER_AGENT ?? "RentAndNest/1.0" },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response?.ok) throw new UpstreamUnavailableError("Nominatim request failed");

  const raw = (await response.json()) as Array<{ place_id: number; display_name: string; type: string; lat: string; lon: string; boundingbox?: string[] }>;
  const data = raw
    .map((item) => ({
      id: String(item.place_id),
      label: item.display_name,
      type: item.type,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      boundingBox: item.boundingbox ?? null,
    }))
    .filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));

  locationCache.set(key, data);
  return data;
}

export async function findFacilities(bounds: Bounds, categories: FacilityCategory[]) {
  if (!categories.length) return { items: [] as Facility[], attribution: ATTRIBUTION };

  const sorted = [...new Set(categories)].sort();
  const { north, south, east, west } = bounds;
  const cacheKey = `${north.toFixed(3)}:${south.toFixed(3)}:${east.toFixed(3)}:${west.toFixed(3)}:${sorted.join(",")}`;
  const cached = facilityCache.get(cacheKey);
  if (cached) return cached;

  const clauses = sorted.map((category) => `node[${FACILITY_CATEGORIES[category].filter}](${south},${west},${north},${east});`).join("");
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: `[out:json][timeout:15];(${clauses});out body 300;`,
    headers: { "Content-Type": "text/plain" },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!response?.ok) throw new UpstreamUnavailableError("Overpass request failed");

  const raw = (await response.json()) as { elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }> };
  const items: Facility[] = [];
  for (const element of raw.elements ?? []) {
    const tags = element.tags ?? {};
    const category = sorted.find((candidate) => FACILITY_CATEGORIES[candidate].matches(tags));
    if (!category) continue;
    items.push({
      id: String(element.id),
      source: "openstreetmap",
      sourceId: String(element.id),
      name: tags.name ?? "Unnamed facility",
      category,
      latitude: element.lat,
      longitude: element.lon,
      address: tags["addr:street"] ?? null,
    });
    if (items.length >= 300) break;
  }

  const data = { items, attribution: ATTRIBUTION };
  facilityCache.set(cacheKey, data);
  return data;
}
