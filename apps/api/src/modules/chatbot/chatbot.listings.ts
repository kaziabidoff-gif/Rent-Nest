import { ListingStatus, ListingType, type Prisma, type PrismaClient } from "@prisma/client";
import { TtlCache } from "../../core/ttl-cache";
import {
  resolveSearch,
  type KnownLocation,
  type LocationMatch,
  type SearchCriteria,
} from "./chatbot.criteria";
import type { ChatTurn } from "./chatbot.validation";

export const MAX_CONTEXT_LISTINGS = 8;
const MAX_LOCATIONS = 500;

export type ListingContext = {
  id: string;
  title: string;
  city: string;
  area: string | null;
  kind: string;
  price: string;
  bedrooms: number | null;
  capacity: number | null;
  url: string;
};
export type ListingSearchResult = { exact: boolean; listings: ListingContext[] };

function priceFilter({ minPrice, maxPrice }: SearchCriteria): Prisma.ListingWhereInput {
  if (minPrice === undefined && maxPrice === undefined) return {};
  return {
    price: {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    },
  };
}

/** Category and capacity exist only on short-term listings. */
function shortTermFilter({ category, minCapacity }: SearchCriteria): Prisma.ListingWhereInput {
  if (!category && minCapacity === undefined) return {};
  return {
    shortTermDetails: {
      is: {
        ...(category ? { category } : {}),
        ...(minCapacity !== undefined ? { capacity: { gte: minCapacity } } : {}),
      },
    },
  };
}

export function buildWhere(
  criteria: SearchCriteria,
  location: LocationMatch,
): Prisma.ListingWhereInput {
  const { listingType, propertyType, bedrooms } = criteria;
  return {
    // PUBLISHED is this schema's publicly visible ("active") status.
    status: ListingStatus.PUBLISHED,
    ...(listingType ? { listingType } : {}),
    ...(propertyType ? { propertyType } : {}),
    ...priceFilter(criteria),
    ...(bedrooms !== undefined ? { longTermDetails: { is: { bedrooms } } } : {}),
    ...shortTermFilter(criteria),
    ...(location.areas.length ? { area: { in: location.areas } } : {}),
    ...(location.cities.length ? { city: { in: location.cities } } : {}),
  };
}

/** The exact search first, then looser ones so the assistant can offer real alternatives instead of nothing. */
export function searchAttempts(
  criteria: SearchCriteria,
  location: LocationMatch,
): Prisma.ListingWhereInput[] {
  const anywhere: LocationMatch = { areas: [], cities: [] };
  const { listingType, category, minPrice, maxPrice } = criteria;
  const attempts = [
    buildWhere(criteria, location),
    buildWhere({ ...criteria, propertyType: undefined }, location),
    buildWhere({ listingType, category, minPrice, maxPrice }, location),
    buildWhere({ ...criteria, propertyType: undefined }, anywhere),
    buildWhere({ listingType, category, minPrice, maxPrice }, anywhere),
    buildWhere({ listingType }, location),
  ];
  const seen = new Set<string>();
  return attempts.filter((where) => {
    const key = JSON.stringify(where);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const listingSelect = {
  id: true,
  title: true,
  city: true,
  area: true,
  listingType: true,
  propertyType: true,
  price: true,
  longTermDetails: { select: { bedrooms: true } },
  shortTermDetails: { select: { category: true, pricingUnit: true, capacity: true } },
} satisfies Prisma.ListingSelect;
type ListingRow = Prisma.ListingGetPayload<{ select: typeof listingSelect }>;

const words = (value: string) => value.toLowerCase().replaceAll("_", " ");
/** Titles are typed by hosts: one line, no brackets, so they cannot break the link format or fake extra rows. */
const cleanLabel = (value: string) =>
  value
    .replace(/[\s[\]]+/g, " ")
    .trim()
    .slice(0, 120);

export function toListingContext(listing: ListingRow): ListingContext {
  const short = listing.shortTermDetails;
  const longTerm = listing.listingType === ListingType.LONG_TERM;
  const unit = longTerm ? "month" : short ? words(short.pricingUnit) : null;
  return {
    id: listing.id,
    title: cleanLabel(listing.title),
    city: cleanLabel(listing.city),
    area: listing.area ? cleanLabel(listing.area) : null,
    kind: longTerm
      ? `long-term ${words(listing.propertyType)}`
      : `short-term ${words(short?.category ?? listing.propertyType)}`,
    price: `BDT ${Number(listing.price).toLocaleString("en-US", { maximumFractionDigits: 2 })}${unit ? ` per ${unit}` : ""}`,
    bedrooms: listing.longTermDetails?.bedrooms ?? null,
    capacity: short?.capacity ?? null,
    url: `/listings/${listing.id}`,
  };
}

export function createListingLookup(db: Pick<PrismaClient, "listing">) {
  const locationCache = new TtlCache<KnownLocation[]>(5 * 60_000, 1);

  async function knownLocations() {
    const cached = locationCache.get("all");
    if (cached) return cached;
    const rows = await db.listing.findMany({
      where: { status: ListingStatus.PUBLISHED },
      distinct: ["city", "area"],
      select: { city: true, area: true },
      take: MAX_LOCATIONS,
    });
    locationCache.set("all", rows);
    return rows;
  }

  return {
    async search(message: string, history: readonly ChatTurn[]): Promise<ListingSearchResult> {
      const { criteria, location } = resolveSearch(message, history, await knownLocations());
      const orderBy: Prisma.ListingOrderByWithRelationInput[] =
        criteria.maxPrice !== undefined || /cheap/i.test(message)
          ? [{ price: "asc" }, { id: "asc" }]
          : [{ publishedAt: "desc" }, { id: "asc" }];
      for (const [index, where] of searchAttempts(criteria, location).entries()) {
        const rows = await db.listing.findMany({
          where,
          select: listingSelect,
          orderBy,
          take: MAX_CONTEXT_LISTINGS,
        });
        if (rows.length) return { exact: index === 0, listings: rows.map(toListingContext) };
      }
      return { exact: false, listings: [] };
    },

    /** Of the given IDs, those that are really published listings. */
    async publishedIds(ids: string[]): Promise<string[]> {
      const rows = await db.listing.findMany({
        where: { id: { in: ids }, status: ListingStatus.PUBLISHED },
        select: { id: true },
      });
      return rows.map((row) => row.id);
    },
  };
}
