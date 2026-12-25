import {
  ListingStatus,
  ListingType,
  Prisma,
  PropertyType,
  ShortTermCategory,
} from "@prisma/client";
import { isUuid } from "../../core/uuid";

/**
 * Unified search for GET /api/v1/listings (Module 2).
 *
 * `parseListingSearch` turns raw query parameters into a Prisma `where`, `orderBy` and page window.
 * It is pure (no database access) so every rule can be unit-tested. Every filter is optional and
 * filters combine with AND. Invalid values are rejected with field-level issues rather than
 * silently ignored, and only PUBLISHED listings are ever searched.
 */

export const SORT_OPTIONS = ["newest", "price_asc", "price_desc"] as const;
export type ListingSort = (typeof SORT_OPTIONS)[number];

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;
const MAX_PAGE = 1000;
const MAX_AMENITY_FILTERS = 10;
const MAX_TEXT_LENGTH = 100;
const MAX_PRICE = 9_999_999_999.99; // Decimal(12,2)

export type SearchIssue = { field: string; message: string };

export class ListingSearchError extends Error {
  constructor(
    public readonly code: "VALIDATION_ERROR" | "INVALID_BOUNDS",
    message: string,
    public readonly details: SearchIssue[],
  ) {
    super(message);
  }
}

export type ListingSearch = {
  where: Prisma.ListingWhereInput;
  orderBy: Prisma.ListingOrderByWithRelationInput[];
  page: number;
  limit: number;
  skip: number;
};

type Query = Record<string, unknown>;

/** A single value; a repeated parameter (`?category=A&category=B`) is joined into a comma list. */
function single(query: Query, key: string): string | undefined {
  const value = query[key];
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value) && value.every((item) => typeof item === "string"))
    return value.join(",").trim();
  return undefined;
}

/** True when the parameter is present with a non-empty value (an empty form field means "no filter"). */
function present(query: Query, key: string): boolean {
  const value = single(query, key);
  return value !== undefined && value !== "";
}

function list(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function number(value: string): number {
  return value === "" ? NaN : Number(value);
}

const insensitive = (text: string) => ({ contains: text, mode: Prisma.QueryMode.insensitive });

const ORDER_BY: Record<ListingSort, Prisma.ListingOrderByWithRelationInput[]> = {
  // `id` is a stable tie-breaker so paging never repeats or skips a listing with an equal sort key.
  newest: [{ publishedAt: "desc" }, { id: "asc" }],
  price_asc: [{ price: "asc" }, { publishedAt: "desc" }, { id: "asc" }],
  price_desc: [{ price: "desc" }, { publishedAt: "desc" }, { id: "asc" }],
};

export function parseListingSearch(query: Query): ListingSearch {
  const issues: SearchIssue[] = [];
  const and: Prisma.ListingWhereInput[] = [];
  const where: Prisma.ListingWhereInput = { status: ListingStatus.PUBLISHED };

  // Text: keyword across title/description/area/city, plus dedicated city and area filters.
  for (const field of ["q", "city", "area"] as const) {
    const value = single(query, field);
    if (value && value.length > MAX_TEXT_LENGTH)
      issues.push({ field, message: `Must be ${MAX_TEXT_LENGTH} characters or fewer.` });
  }
  const q = single(query, "q") ?? "";
  const city = single(query, "city") ?? "";
  const area = single(query, "area") ?? "";
  if (q && q.length <= MAX_TEXT_LENGTH) {
    and.push({
      OR: [
        { title: insensitive(q) },
        { description: insensitive(q) },
        { area: insensitive(q) },
        { city: insensitive(q) },
      ],
    });
  }
  if (city && city.length <= MAX_TEXT_LENGTH) where.city = insensitive(city);
  if (area && area.length <= MAX_TEXT_LENGTH) where.area = insensitive(area);

  // Listing type: one value or a comma list (e.g. "EXPERIENCE,SHORT_TERM" for the map home).
  if (present(query, "type")) {
    const values = list(single(query, "type")!);
    if (
      values.length &&
      values.every((value) => (Object.values(ListingType) as string[]).includes(value))
    ) {
      where.listingType =
        values.length === 1 ? (values[0] as ListingType) : { in: values as ListingType[] };
    } else
      issues.push({
        field: "type",
        message: `Listing type must be one of: ${Object.values(ListingType).join(", ")}.`,
      });
  }

  // Property type: one value or a comma list (e.g. "VENUE,HALL" for the Venues tile).
  if (present(query, "propertyType")) {
    const values = list(single(query, "propertyType")!.toUpperCase());
    if (values.every((value) => (Object.values(PropertyType) as string[]).includes(value))) {
      where.propertyType =
        values.length === 1 ? (values[0] as PropertyType) : { in: values as PropertyType[] };
    } else issues.push({ field: "propertyType", message: "Property type is invalid." });
  }

  // Short-term filters share one relation filter so category and capacity apply to the same row.
  const shortTerm: Prisma.ShortTermDetailsWhereInput = {};
  if (present(query, "category")) {
    const values = list(single(query, "category")!.toUpperCase());
    if (values.every((value) => (Object.values(ShortTermCategory) as string[]).includes(value))) {
      shortTerm.category = { in: values as ShortTermCategory[] };
    } else issues.push({ field: "category", message: "Category is invalid." });
  }
  if (present(query, "minCapacity")) {
    const value = number(single(query, "minCapacity")!);
    if (Number.isInteger(value) && value >= 1 && value <= 100_000)
      shortTerm.capacity = { gte: value };
    else
      issues.push({
        field: "minCapacity",
        message: "Capacity must be a whole number from 1 to 100000.",
      });
  }
  // A short-term-only filter excludes long-term listings, which have no short-term details.
  if (Object.keys(shortTerm).length) where.shortTermDetails = { is: shortTerm };

  // Long-term filter kept from features/interactive-map.
  if (present(query, "bedrooms")) {
    const value = number(single(query, "bedrooms")!);
    if (Number.isInteger(value) && value >= 0 && value <= 1000)
      where.longTermDetails = { is: { bedrooms: { gte: value } } };
    else
      issues.push({
        field: "bedrooms",
        message: "Bedrooms must be a whole number from 0 to 1000.",
      });
  }

  // Price range. Prices are compared as stored; the UI explains that units differ by listing type.
  const price: Prisma.DecimalFilter<"Listing"> = {};
  let minPrice: number | undefined;
  let maxPrice: number | undefined;
  for (const field of ["minPrice", "maxPrice"] as const) {
    if (!present(query, field)) continue;
    const value = number(single(query, field)!);
    if (!Number.isFinite(value) || value < 0 || value > MAX_PRICE) {
      issues.push({ field, message: "Price must be a number of 0 or more." });
      continue;
    }
    if (field === "minPrice") {
      minPrice = value;
      price.gte = value;
    } else {
      maxPrice = value;
      price.lte = value;
    }
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    issues.push({
      field: "maxPrice",
      message: "Maximum price cannot be less than the minimum price.",
    });
  }
  if (Object.keys(price).length) where.price = price;

  // Facilities: a listing must offer every selected facility.
  if (present(query, "amenities")) {
    const ids = list(single(query, "amenities")!);
    if (ids.length > MAX_AMENITY_FILTERS)
      issues.push({
        field: "amenities",
        message: `Choose at most ${MAX_AMENITY_FILTERS} facilities.`,
      });
    else if (!ids.every(isUuid))
      issues.push({ field: "amenities", message: "Facility IDs are invalid." });
    else for (const amenityId of ids) and.push({ amenities: { some: { amenityId } } });
  }

  // "When": an experience needs an open time on that Dhaka day. Stays and homes are not dated here.
  if (present(query, "day")) {
    const value = single(query, "day")!;
    const start = new Date(`${value}T00:00:00+06:00`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(start.getTime())) {
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      and.push({
        OR: [
          { listingType: { not: ListingType.EXPERIENCE } },
          { sessions: { some: { cancelledAt: null, startAt: { gte: start, lt: end } } } },
        ],
      });
    } else issues.push({ field: "day", message: "Day must be a date such as 2026-12-26." });
  }

  // Sorting from a fixed allow-list only; database field names are never taken from the client.
  let sort: ListingSort = "newest";
  if (present(query, "sort")) {
    const value = single(query, "sort") as ListingSort;
    if (SORT_OPTIONS.includes(value)) sort = value;
    else
      issues.push({ field: "sort", message: `Sort must be one of: ${SORT_OPTIONS.join(", ")}.` });
  }

  // Pagination.
  let page = 1;
  let limit = DEFAULT_PAGE_SIZE;
  if (present(query, "page")) {
    const value = number(single(query, "page")!);
    if (Number.isInteger(value) && value >= 1 && value <= MAX_PAGE) page = value;
    else
      issues.push({ field: "page", message: `Page must be a whole number from 1 to ${MAX_PAGE}.` });
  }
  if (present(query, "limit")) {
    const value = number(single(query, "limit")!);
    if (Number.isInteger(value) && value >= 1 && value <= MAX_PAGE_SIZE) limit = value;
    else
      issues.push({
        field: "limit",
        message: `Limit must be a whole number from 1 to ${MAX_PAGE_SIZE}.`,
      });
  }

  if (issues.length)
    throw new ListingSearchError("VALIDATION_ERROR", "One or more filters are invalid.", issues);

  // Map bounds (features/interactive-map): all four or none, north > south and east > west.
  const boundKeys = ["north", "south", "east", "west"] as const;
  if (boundKeys.some((key) => query[key] !== undefined)) {
    const [north, south, east, west] = boundKeys.map((key) => number(single(query, key) ?? ""));
    const valid =
      [north, south].every((value) => Number.isFinite(value) && value >= -90 && value <= 90) &&
      [east, west].every((value) => Number.isFinite(value) && value >= -180 && value <= 180) &&
      north > south &&
      east > west;
    if (!valid)
      throw new ListingSearchError("INVALID_BOUNDS", "Map bounds are invalid.", [
        { field: "bounds", message: "Provide north > south and east > west within valid ranges." },
      ]);
    where.publicLatitude = { gte: south, lte: north };
    where.publicLongitude = { gte: west, lte: east };
  }

  if (and.length) where.AND = and;
  return { where, orderBy: ORDER_BY[sort], page, limit, skip: (page - 1) * limit };
}
