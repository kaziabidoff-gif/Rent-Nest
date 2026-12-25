import { StaleCache } from "../../core/stale-cache";
import {
  activeCategories,
  categorySetHash,
  type InsightCategoryConfig,
  type InsightCategoryId,
} from "./neighbourhood.categories";
import { config, MAX_PLACES_PER_LISTING } from "./neighbourhood.config";
import {
  OverpassProvider,
  UpstreamUnavailableError,
  type Bounds,
  type InsightsProvider,
  type Point,
  type RawPlace,
} from "./neighbourhood.overpass";
import { haversineMeters, travelConfig, walkingMinutes } from "./neighbourhood.travel";

export const SOURCE = {
  name: "OpenStreetMap",
  attribution: "© OpenStreetMap contributors",
  note: "Based on OpenStreetMap. Data may be incomplete or out of date.",
};

export type Place = RawPlace & {
  category: InsightCategoryId;
  distanceMeters: number;
  walkingMinutes: number;
};

export type InsightCategoryResult = {
  id: InsightCategoryId;
  label: string;
  labelBn: string;
  count: number;
  nearestMeters: number | null;
  places: Array<Omit<Place, "sourceId">>;
};

type Cached<T> = { value: T; fetchedAt: string; stale: boolean };

/** Fresh hit, else fetch (one call shared by concurrent callers), else stale copy, else throw. */
function createReader<T>(cache: StaleCache<T>) {
  const inflight = new Map<string, Promise<T>>();
  return async (key: string, load: () => Promise<T>): Promise<Cached<T>> => {
    const hit = cache.get(key);
    if (hit?.fresh)
      return { value: hit.value, fetchedAt: new Date(hit.storedAt).toISOString(), stale: false };
    let pending = inflight.get(key);
    if (!pending) {
      pending = load().finally(() => inflight.delete(key));
      inflight.set(key, pending);
    }
    try {
      const value = await pending;
      cache.set(key, value);
      return { value, fetchedAt: new Date().toISOString(), stale: false };
    } catch (error) {
      if (hit)
        return { value: hit.value, fetchedAt: new Date(hit.storedAt).toISOString(), stale: true };
      throw error instanceof UpstreamUnavailableError
        ? error
        : new UpstreamUnavailableError("Provider failed");
    }
  };
}

const round4 = (value: number) => Math.round(value * 1e4) / 1e4;

export function snapBounds(bounds: Bounds): Bounds {
  const floor = (v: number) => Math.round(Math.floor(v * 100 + 1e-9)) / 100;
  const ceil = (v: number) => Math.round(Math.ceil(v * 100 - 1e-9)) / 100;
  return {
    south: floor(bounds.south),
    west: floor(bounds.west),
    north: ceil(bounds.north),
    east: ceil(bounds.east),
  };
}

export function createNeighbourhoodService(provider: InsightsProvider = new OverpassProvider()) {
  const aroundRead = createReader(
    new StaleCache<RawPlace[]>(config.cacheFreshMs, config.staleMs, config.insightsCacheEntries),
  );
  const boundsRead = createReader(
    new StaleCache<{ places: RawPlace[]; truncated: boolean }>(
      config.cacheFreshMs,
      config.staleMs,
      config.boundsCacheEntries,
    ),
  );

  function withDistance(place: RawPlace, origin: Point): Place {
    const distanceMeters = Math.round(
      haversineMeters(origin.latitude, origin.longitude, place.latitude, place.longitude),
    );
    return { ...place, distanceMeters, walkingMinutes: walkingMinutes(distanceMeters) };
  }

  /** The engine takes coordinates only; it knows nothing about listings. */
  async function getInsightsAround(
    origin: Point,
    radiusM: number,
    requested: readonly InsightCategoryConfig[],
  ) {
    const all = activeCategories();
    const key = `ins:v1:${round4(origin.latitude)}:${round4(origin.longitude)}:${radiusM}:${categorySetHash(all)}`;
    const { value, fetchedAt, stale } = await aroundRead(key, () =>
      provider.fetchAround(origin, radiusM, all),
    );

    const byCategory = new Map<InsightCategoryId, Place[]>();
    for (const raw of value) {
      const place = withDistance(raw, origin);
      if (place.distanceMeters > radiusM) continue; // `around` measures to geometry; the returned point may be a centre
      (
        byCategory.get(place.category) ?? byCategory.set(place.category, []).get(place.category)!
      ).push(place);
    }

    let remaining = MAX_PLACES_PER_LISTING;
    const categories: InsightCategoryResult[] = requested.map((category) => {
      const places = (byCategory.get(category.id) ?? []).sort(
        (a, b) =>
          a.distanceMeters - b.distanceMeters ||
          (a.name ?? "").localeCompare(b.name ?? "") ||
          a.id.localeCompare(b.id),
      );
      const kept = places.slice(0, Math.min(category.maxPerListing, remaining));
      remaining -= kept.length;
      return {
        id: category.id,
        label: category.label.en,
        labelBn: category.label.bn,
        count: places.length,
        nearestMeters: places[0]?.distanceMeters ?? null,
        places: kept.map(({ sourceId: _sourceId, ...rest }) => rest),
      };
    });

    return {
      radiusMeters: radiusM,
      origin: {
        latitude: round4(origin.latitude),
        longitude: round4(origin.longitude),
        approximate: true,
      },
      travel: {
        mode: "walking",
        speedMetersPerMinute: travelConfig.WALKING_SPEED_M_PER_MIN,
        routeFactor: travelConfig.ROUTE_FACTOR,
        isEstimate: true,
      },
      categories,
      source: SOURCE,
      fetchedAt,
      stale,
    };
  }

  async function getFacilitiesInBounds(
    bounds: Bounds,
    requested: readonly InsightCategoryConfig[],
    origin?: Point,
  ) {
    if (!requested.length)
      return {
        items: [],
        truncated: false,
        attribution: SOURCE.attribution,
        fetchedAt: new Date().toISOString(),
        stale: false,
      };
    const snapped = snapBounds(bounds);
    const key = `fac:v1:${snapped.south}:${snapped.west}:${snapped.north}:${snapped.east}:${categorySetHash(requested)}`;
    const { value, fetchedAt, stale } = await boundsRead(key, () =>
      provider.fetchBounds(snapped, requested),
    );

    const items = value.places
      .filter(
        (p) =>
          p.latitude >= bounds.south &&
          p.latitude <= bounds.north &&
          p.longitude >= bounds.west &&
          p.longitude <= bounds.east,
      )
      .map((p) => {
        const distance = origin ? withDistance(p, origin) : null;
        return {
          id: p.id,
          source: "openstreetmap" as const,
          sourceId: p.sourceId,
          name: p.name,
          nameBn: p.nameBn,
          category: p.category,
          subtype: p.subtype,
          subtypeLabel: p.subtypeLabel,
          latitude: p.latitude,
          longitude: p.longitude,
          address: p.address,
          distanceMeters: distance?.distanceMeters ?? null,
          walkingMinutes: distance?.walkingMinutes ?? null,
        };
      });
    return { items, truncated: value.truncated, attribution: SOURCE.attribution, fetchedAt, stale };
  }

  return { getInsightsAround, getFacilitiesInBounds };
}
