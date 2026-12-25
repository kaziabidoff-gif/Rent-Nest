/** Small geo helpers shared by the dashboard map panel and /map. */
export const DHAKA: [number, number] = [23.8103, 90.4125];
export const NEARBY_RADIUS_M = 1000;

const EARTH_RADIUS_M = 6371000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Bounding box that contains the circle, for the listings API `north/south/east/west` filter. */
export function boundsAround(center: { lat: number; lng: number }, radiusM: number) {
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng = dLat / Math.cos(rad(center.lat));
  return {
    north: center.lat + dLat,
    south: center.lat - dLat,
    east: center.lng + dLng,
    west: center.lng - dLng,
  };
}

type WithPublicCoords = { publicLatitude: number | null; publicLongitude: number | null };

/** Keeps only items whose public coordinates are within `radiusM` of the centre. */
export function withinRadius<T extends WithPublicCoords>(
  items: T[],
  center: { lat: number; lng: number },
  radiusM: number,
): T[] {
  return items.filter(
    (item) =>
      item.publicLatitude !== null &&
      item.publicLongitude !== null &&
      haversineMeters(center, { lat: item.publicLatitude, lng: item.publicLongitude }) <= radiusM,
  );
}
