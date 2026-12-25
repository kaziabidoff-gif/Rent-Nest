import { TtlCache } from "../../core/ttl-cache";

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

export class UpstreamUnavailableError extends Error {}

const locationCache = new TtlCache<LocationResult[]>(DAY_MS, 1_000);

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
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`,
    {
      headers: { "User-Agent": process.env.GEOCODING_USER_AGENT ?? "RentAndNest/1.0" },
      signal: AbortSignal.timeout(10_000),
    },
  ).catch(() => null);
  if (!response?.ok) throw new UpstreamUnavailableError("Nominatim request failed");

  const raw = (await response.json()) as Array<{
    place_id: number;
    display_name: string;
    type: string;
    lat: string;
    lon: string;
    boundingbox?: string[];
  }>;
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
