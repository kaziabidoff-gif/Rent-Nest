import test from "node:test";
import assert from "node:assert/strict";
import { request, setup } from "../listings/listings.test-helpers";
import { createSearchRouter } from "./search.routes";

test("public listings filter by public map bounds and omit exact coordinates", async () => {
  const { router, getQuery } = await setup(createSearchRouter);
  const result = await request(router, "GET", "/?north=24&south=23&east=91&west=90");
  assert.equal(result.status, 200);
  const query = getQuery() as {
    publicLatitude: { gte: number; lte: number };
    publicLongitude: { gte: number; lte: number };
  };
  assert.deepEqual(query.publicLatitude, { gte: 23, lte: 24 });
  assert.deepEqual(query.publicLongitude, { gte: 90, lte: 91 });
  const serialized = JSON.stringify(result.body);
  assert.equal(serialized.includes('"latitude"'), false);
  assert.equal(serialized.includes('"longitude"'), false);
  assert.match(serialized, /publicLatitude/);
});

test("public listings accept a comma-separated property type filter", async () => {
  const { router, getQuery } = await setup(createSearchRouter);
  const result = await request(router, "GET", "/?propertyType=VENUE,HALL");
  assert.equal(result.status, 200);
  assert.deepEqual((getQuery() as { propertyType: unknown }).propertyType, {
    in: ["VENUE", "HALL"],
  });
});

test("public listings reject an unknown property type and inverted bounds", async () => {
  const { router } = await setup(createSearchRouter);
  assert.equal((await request(router, "GET", "/?propertyType=CASTLE")).status, 400);
  assert.equal((await request(router, "GET", "/?north=24&south=23&east=90&west=91")).status, 400);
});

test("public listing route rejects incomplete map bounds", async () => {
  const { router, getQuery } = await setup(createSearchRouter);
  const result = await request(router, "GET", "/?north=24&south=23");
  assert.equal(result.status, 400);
  assert.equal(getQuery(), undefined);
});

test("public listings return a pagination envelope with defaults (page 1, 20 per page, newest first)", async () => {
  const { router, getFindManyArgs } = await setup(createSearchRouter);
  const result = await request(router, "GET", "/");
  assert.equal(result.status, 200);
  const body = result.body as {
    success: boolean;
    data: unknown[];
    pagination: Record<string, number>;
  };
  assert.equal(body.success, true);
  assert.equal(body.data.length, 1);
  assert.deepEqual(body.pagination, { page: 1, limit: 20, total: 41, totalPages: 3 });
  const args = getFindManyArgs() as { skip: number; take: number; orderBy: unknown[] };
  assert.equal(args.skip, 0);
  assert.equal(args.take, 20);
  assert.deepEqual(args.orderBy[0], { publishedAt: "desc" });
});

test("public listings apply page, limit and price sort", async () => {
  const { router, getFindManyArgs } = await setup(createSearchRouter);
  const result = await request(router, "GET", "/?page=3&limit=10&sort=price_asc");
  assert.equal(result.status, 200);
  assert.deepEqual((result.body as { pagination: unknown }).pagination, {
    page: 3,
    limit: 10,
    total: 41,
    totalPages: 5,
  });
  const args = getFindManyArgs() as { skip: number; take: number; orderBy: unknown[] };
  assert.equal(args.skip, 20);
  assert.equal(args.take, 10);
  assert.deepEqual(args.orderBy[0], { price: "asc" });
});

test("public listings combine short-term category, capacity and facility filters", async () => {
  const { router, getQuery } = await setup(createSearchRouter);
  const amenity = "a2000000-0000-4000-8000-000000000001";
  const result = await request(
    router,
    "GET",
    `/?type=SHORT_TERM&category=PARTY_HALL,SPORTS_TURF&minCapacity=50&amenities=${amenity}`,
  );
  assert.equal(result.status, 200);
  const where = getQuery() as Record<string, unknown>;
  assert.equal(where.status, "PUBLISHED");
  assert.equal(where.listingType, "SHORT_TERM");
  assert.deepEqual(where.shortTermDetails, {
    is: { category: { in: ["PARTY_HALL", "SPORTS_TURF"] }, capacity: { gte: 50 } },
  });
  assert.deepEqual(where.AND, [{ amenities: { some: { amenityId: amenity } } }]);
});

test("public listings reject invalid filters with field-level details and no query", async () => {
  const { router, getQuery } = await setup(createSearchRouter);
  const result = await request(
    router,
    "GET",
    "/?sort=rating&limit=500&minCapacity=0&category=CASINO&minPrice=500&maxPrice=100",
  );
  assert.equal(result.status, 400);
  const error = (result.body as { error: { code: string; details: Array<{ field: string }> } })
    .error;
  assert.equal(error.code, "VALIDATION_ERROR");
  assert.deepEqual(error.details.map((issue) => issue.field).sort(), [
    "category",
    "limit",
    "maxPrice",
    "minCapacity",
    "sort",
  ]);
  assert.equal(getQuery(), undefined);
});
