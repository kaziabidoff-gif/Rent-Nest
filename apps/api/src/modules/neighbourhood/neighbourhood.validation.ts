import { resolveCategories } from "./neighbourhood.categories";
import { config, DEFAULT_RADIUS_M, INSIGHT_RADII } from "./neighbourhood.config";
import type { Bounds, Point } from "./neighbourhood.overpass";

/** Query parameters can repeat; only the first one counts. */
export const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/** Parses `categories`; undefined means "not supplied". */
export function parseCategories(raw: unknown) {
  const text = first(raw);
  if (typeof text !== "string") return { supplied: false as const, ...resolveCategories([]) };
  return {
    supplied: true as const,
    ...resolveCategories(
      text
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  };
}

/** The search radius in metres, or null when it is not one of the offered ones. */
export function parseRadius(raw: unknown) {
  const value = first(raw);
  const radius = value === undefined ? DEFAULT_RADIUS_M : Number(value);
  return (INSIGHT_RADII as readonly number[]).includes(radius) ? radius : null;
}

/** The visible map area, or null when it is incomplete, inverted or too large to query. */
export function parseBounds(query: Record<string, unknown>): Bounds | null {
  const [north, south, east, west] = ["north", "south", "east", "west"].map((key) =>
    Number(first(query[key]) ?? NaN),
  );
  const maxSpan = config.mapMaxSpanDeg;
  const valid =
    [north, south, east, west].every(Number.isFinite) &&
    north <= 90 &&
    south >= -90 &&
    east <= 180 &&
    west >= -180 &&
    north > south &&
    east > west &&
    north - south <= maxSpan &&
    east - west <= maxSpan;
  return valid ? { north, south, east, west } : null;
}

/** The point distances are measured from: undefined when not asked for, null when unusable. */
export function parseOrigin(query: Record<string, unknown>): Point | null | undefined {
  const latitudeText = first(query.originLat);
  const longitudeText = first(query.originLng);
  if (latitudeText === undefined && longitudeText === undefined) return undefined;
  if (latitudeText === undefined || longitudeText === undefined) return null;

  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);
  const valid =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;
  return valid ? { latitude, longitude } : null;
}
