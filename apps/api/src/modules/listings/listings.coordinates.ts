import { randomInt } from "node:crypto";

/**
 * Public map coordinates are the exact location shifted by up to ±0.002° (roughly ±200 m), so
 * the map never reveals a precise address. Exact coordinates are only returned to the owner.
 */
export function approximateCoordinates(latitude: number, longitude: number) {
  function shifted(value: number, min: number, max: number) {
    let offset = (randomInt(0, 4001) - 2000) / 1_000_000;
    if (value + offset < min || value + offset > max) offset *= -1;
    return Math.max(min, Math.min(max, value + offset));
  }
  return {
    publicLatitude: shifted(latitude, -90, 90),
    publicLongitude: shifted(longitude, -180, 180),
  };
}

type Coordinates = { latitude: number | null; longitude: number | null };
type StoredCoordinates = {
  latitude: { toString(): string } | null;
  longitude: { toString(): string } | null;
  publicLatitude: { toString(): string } | null;
  publicLongitude: { toString(): string } | null;
};

/**
 * Public coordinates for a create or update. They are kept when the exact location is unchanged
 * (so a listing's pin does not jump on every edit), regenerated when it moves, and cleared when
 * the exact location is removed.
 */
export function publicCoordinatesFor(next: Coordinates, existing?: StoredCoordinates) {
  if (next.latitude === null || next.longitude === null)
    return { publicLatitude: null, publicLongitude: null };
  const unchanged =
    existing &&
    existing.latitude !== null &&
    existing.longitude !== null &&
    Number(existing.latitude.toString()) === next.latitude &&
    Number(existing.longitude.toString()) === next.longitude &&
    existing.publicLatitude !== null &&
    existing.publicLongitude !== null;
  if (unchanged) {
    return {
      publicLatitude: Number(existing.publicLatitude!.toString()),
      publicLongitude: Number(existing.publicLongitude!.toString()),
    };
  }
  return approximateCoordinates(next.latitude, next.longitude);
}
