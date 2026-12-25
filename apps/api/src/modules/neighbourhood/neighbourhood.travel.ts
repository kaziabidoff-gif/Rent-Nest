/** Walking-time assumptions. The result is an estimate, not routing. */
export const travelConfig = {
  WALKING_SPEED_M_PER_MIN: 80, // about 4.8 km/h
  ROUTE_FACTOR: 1.25, // streets are longer than a straight line
};

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function walkingMinutes(distanceMeters: number, settings = travelConfig): number {
  return Math.max(
    1,
    Math.ceil((distanceMeters * settings.ROUTE_FACTOR) / settings.WALKING_SPEED_M_PER_MIN),
  );
}
