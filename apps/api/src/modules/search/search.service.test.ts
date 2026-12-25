import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PAGE_SIZE,
  ListingSearchError,
  MAX_PAGE_SIZE,
  parseListingSearch,
} from "./search.service";

const AMENITY_A = "a2000000-0000-4000-8000-000000000001";
const AMENITY_B = "a2000000-0000-4000-8000-000000000002";

function issuesFor(query: Record<string, unknown>): string[] {
  try {
    parseListingSearch(query);
  } catch (error) {
    assert.ok(error instanceof ListingSearchError);
    return error.details.map((issue) => issue.field).sort();
  }
  assert.fail("Expected the search to be rejected.");
}

test("an empty search returns only published listings, newest first, on page 1", () => {
  const search = parseListingSearch({});
  assert.deepEqual(search.where, { status: "PUBLISHED" });
  assert.deepEqual(search.orderBy, [{ publishedAt: "desc" }, { id: "asc" }]);
  assert.equal(search.page, 1);
  assert.equal(search.limit, DEFAULT_PAGE_SIZE);
  assert.equal(search.skip, 0);
});

test("empty form fields are treated as no filter", () => {
  const search = parseListingSearch({
    q: "",
    city: " ",
    type: "",
    category: "",
    minPrice: "",
    maxPrice: "",
    minCapacity: "",
    sort: "",
    page: "",
  });
  assert.deepEqual(search.where, { status: "PUBLISHED" });
});

test("keyword searches title, description, area and city case-insensitively", () => {
  const { where } = parseListingSearch({ q: "  gulshan " });
  const keyword = { contains: "gulshan", mode: "insensitive" };
  assert.deepEqual(where.AND, [
    { OR: [{ title: keyword }, { description: keyword }, { area: keyword }, { city: keyword }] },
  ]);
});

test("city and area are separate partial, case-insensitive filters", () => {
  const { where } = parseListingSearch({ city: "Dhaka", area: "Banani" });
  assert.deepEqual(where.city, { contains: "Dhaka", mode: "insensitive" });
  assert.deepEqual(where.area, { contains: "Banani", mode: "insensitive" });
});

test("type, category list and minimum capacity combine; category is case-insensitive and de-duplicated", () => {
  const { where } = parseListingSearch({
    type: "SHORT_TERM",
    category: "party_hall,PARTY_HALL, resort",
    minCapacity: "25",
  });
  assert.equal(where.listingType, "SHORT_TERM");
  assert.deepEqual(where.shortTermDetails, {
    is: { category: { in: ["PARTY_HALL", "RESORT"] }, capacity: { gte: 25 } },
  });
});

test("a repeated category parameter is accepted like a comma list", () => {
  const { where } = parseListingSearch({ category: ["SPORTS_TURF", "GAMING_ZONE"] });
  assert.deepEqual(where.shortTermDetails, {
    is: { category: { in: ["SPORTS_TURF", "GAMING_ZONE"] } },
  });
});

test("price range filters on the stored price and allows equal bounds", () => {
  const { where } = parseListingSearch({ minPrice: "1000", maxPrice: "1000" });
  assert.deepEqual(where.price, { gte: 1000, lte: 1000 });
});

test("every selected facility must be present (AND)", () => {
  const { where } = parseListingSearch({ amenities: `${AMENITY_A},${AMENITY_B},${AMENITY_A}` });
  assert.deepEqual(where.AND, [
    { amenities: { some: { amenityId: AMENITY_A } } },
    { amenities: { some: { amenityId: AMENITY_B } } },
  ]);
});

test("bedrooms keeps the long-term filter from the map branch", () => {
  const { where } = parseListingSearch({ bedrooms: "2" });
  assert.deepEqual(where.longTermDetails, { is: { bedrooms: { gte: 2 } } });
});

test("sort options map to an allow-listed order with a stable tie-breaker", () => {
  assert.deepEqual(parseListingSearch({ sort: "price_asc" }).orderBy, [
    { price: "asc" },
    { publishedAt: "desc" },
    { id: "asc" },
  ]);
  assert.deepEqual(parseListingSearch({ sort: "price_desc" }).orderBy, [
    { price: "desc" },
    { publishedAt: "desc" },
    { id: "asc" },
  ]);
});

test("page and limit compute the offset; the limit is capped", () => {
  const search = parseListingSearch({ page: "4", limit: String(MAX_PAGE_SIZE) });
  assert.equal(search.skip, 3 * MAX_PAGE_SIZE);
  assert.equal(search.limit, MAX_PAGE_SIZE);
  assert.deepEqual(issuesFor({ limit: String(MAX_PAGE_SIZE + 1) }), ["limit"]);
  assert.deepEqual(issuesFor({ page: "0" }), ["page"]);
  assert.deepEqual(issuesFor({ page: "1.5" }), ["page"]);
});

test("invalid values are reported together, one issue per field", () => {
  assert.deepEqual(
    issuesFor({
      type: "WEEKLY",
      category: "CASINO",
      minCapacity: "-1",
      minPrice: "abc",
      sort: "rating",
      amenities: "not-a-uuid",
      propertyType: "CASTLE",
      bedrooms: "two",
    }),
    [
      "amenities",
      "bedrooms",
      "category",
      "minCapacity",
      "minPrice",
      "propertyType",
      "sort",
      "type",
    ],
  );
});

test("an inverted price range is rejected on maxPrice", () => {
  assert.deepEqual(issuesFor({ minPrice: "500", maxPrice: "100" }), ["maxPrice"]);
});

test("too many facilities or an over-long keyword are rejected", () => {
  const many = Array.from(
    { length: 11 },
    (_, index) => `a2000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  ).join(",");
  assert.deepEqual(issuesFor({ amenities: many }), ["amenities"]);
  assert.deepEqual(issuesFor({ q: "x".repeat(101) }), ["q"]);
});

test("map bounds still filter public coordinates and reject incomplete or inverted boxes", () => {
  const { where } = parseListingSearch({ north: "24", south: "23", east: "91", west: "90" });
  assert.deepEqual(where.publicLatitude, { gte: 23, lte: 24 });
  assert.deepEqual(where.publicLongitude, { gte: 90, lte: 91 });
  assert.throws(
    () => parseListingSearch({ north: "24", south: "23" }),
    (error) => error instanceof ListingSearchError && error.code === "INVALID_BOUNDS",
  );
  assert.throws(
    () => parseListingSearch({ north: "23", south: "24", east: "91", west: "90" }),
    (error) => error instanceof ListingSearchError && error.code === "INVALID_BOUNDS",
  );
});

test("type accepts a comma list and rejects the whole list when one value is unknown", () => {
  assert.deepEqual(parseListingSearch({ type: "EXPERIENCE,SHORT_TERM" }).where.listingType, {
    in: ["EXPERIENCE", "SHORT_TERM"],
  });
  assert.equal(parseListingSearch({ type: "EXPERIENCE" }).where.listingType, "EXPERIENCE");
  assert.deepEqual(issuesFor({ type: "EXPERIENCE,WEEKLY" }), ["type"]);
});

test("a day keeps experiences with a time on that Dhaka day, and leaves other listings", () => {
  const { where } = parseListingSearch({ day: "2026-12-26" });
  assert.deepEqual(where.AND, [
    {
      OR: [
        { listingType: { not: "EXPERIENCE" } },
        {
          sessions: {
            some: {
              cancelledAt: null,
              startAt: {
                gte: new Date("2026-12-25T18:00:00.000Z"),
                lt: new Date("2026-12-26T18:00:00.000Z"),
              },
            },
          },
        },
      ],
    },
  ]);
  assert.throws(() => parseListingSearch({ day: "saturday" }), ListingSearchError);
});
