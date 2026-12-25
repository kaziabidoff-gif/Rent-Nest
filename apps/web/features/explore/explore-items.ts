/** Pure rules of the Explore page: what kind a listing is, how far it is and what to show. */
import { type Listing } from "../listings/listings.types";
import { DHAKA, haversineMeters } from "../map/components/geo";

export type Kind = "experience" | "stay" | "rent";
export type KindFilter = "all" | Kind;
export type Sort = "newest" | "nearest" | "price_asc" | "price_desc" | "rating";
export type Point = { lat: number; lng: number };

/** An experience further than this from the city is a trip out of town. */
export const AWAY_METERS = 40_000;
const CITY_CENTRE: Point = { lat: DHAKA[0], lng: DHAKA[1] };

export function kindOf(listing: Pick<Listing, "listingType">): Kind {
  if (listing.listingType === "EXPERIENCE") return "experience";
  return listing.listingType === "SHORT_TERM" ? "stay" : "rent";
}

export function pointOf(
  listing: Pick<Listing, "publicLatitude" | "publicLongitude">,
): Point | null {
  if (listing.publicLatitude === null || listing.publicLongitude === null) return null;
  return { lat: Number(listing.publicLatitude), lng: Number(listing.publicLongitude) };
}

export function metersFrom(listing: Listing, origin: Point | null): number | null {
  const point = pointOf(listing);
  return origin && point ? haversineMeters(origin, point) : null;
}

export function isTrip(listing: Listing): boolean {
  if (kindOf(listing) !== "experience") return false;
  const meters = metersFrom(listing, CITY_CENTRE);
  return meters !== null && meters > AWAY_METERS;
}

export function withinDistance(
  listings: Listing[],
  origin: Point | null,
  kilometres: number | null,
): Listing[] {
  if (!origin || !kilometres) return listings;
  return listings.filter((listing) => {
    const meters = metersFrom(listing, origin);
    return meters !== null && meters <= kilometres * 1000;
  });
}

export function sortListings(listings: Listing[], sort: Sort, origin: Point | null): Listing[] {
  if (sort === "newest" || (sort === "nearest" && !origin)) return listings;
  const value = (listing: Listing) => {
    if (sort === "nearest") return metersFrom(listing, origin) ?? Number.MAX_SAFE_INTEGER;
    if (sort === "rating") return -(listing.rating?.average ?? 0);
    return sort === "price_asc" ? listing.price : -listing.price;
  };
  return [...listings].sort((first, second) => value(first) - value(second));
}

export function countByKind(listings: Listing[]): Record<KindFilter, number> {
  const counts = { all: listings.length, experience: 0, stay: 0, rent: 0 };
  for (const listing of listings) counts[kindOf(listing)] += 1;
  return counts;
}

/**
 * The travel time filter only changes homes to rent. `minutesById` holds the homes that have a
 * route; a home without one, or further than the limit, is left out. Everything else stays.
 */
export function applyTravelTime(
  listings: Listing[],
  minutesById: Map<string, number> | null,
  limit: number,
): Listing[] {
  if (!minutesById) return listings;
  return listings.filter((listing) => {
    if (kindOf(listing) !== "rent") return true;
    const minutes = minutesById.get(listing.id);
    return minutes !== undefined && minutes <= limit;
  });
}

/**
 * The phone's "Near you": the three kinds in turn, each in the order given, so the first cards show
 * what there is rather than one kind only.
 */
export function mixKinds(listings: Listing[]): Listing[] {
  const groups = (["experience", "rent", "stay"] as const).map((kind) =>
    listings.filter((listing) => kindOf(listing) === kind),
  );
  const longest = Math.max(...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, turn) => groups.map((group) => group[turn]))
    .flat()
    .filter(Boolean);
}
