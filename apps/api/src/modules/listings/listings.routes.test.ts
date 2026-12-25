import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const provider = { id: "provider-1", verificationStatus: "VERIFIED" };
function listing(overrides: Record<string, unknown> = {}) {
  return {
    id: "listing-1",
    providerId: provider.id,
    title: "Sunny apartment",
    description: "Near the park",
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
    status: "PUBLISHED",
    address: "12 Lake Road",
    city: "Dhaka",
    area: "Gulshan",
    latitude: 23.7925123,
    longitude: 90.4078123,
    publicLatitude: 23.7931,
    publicLongitude: 90.4069,
    price: { toString: () => "35000.00" },
    currency: "BDT",
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    media: [{ id: "media-1", storageKey: "private-key", fileUrl: "https://cdn.test/image.jpg" }],
    longTermDetails: {
      bedrooms: 2,
      bathrooms: 1,
      floorAreaSqft: { toString: () => "950.00" },
      securityDeposit: null,
    },
    shortTermDetails: null,
    extraCharges: [],
    amenities: [],
    ...overrides,
  };
}

async function setup(overrides: Record<string, unknown> = {}) {
  const { createListingsRouter } = await import("./listings.routes");
  let query: Record<string, unknown> | undefined;
  let findManyArgs: Record<string, unknown> | undefined;
  let createdData: Record<string, unknown> | undefined;
  let updatedData: Record<string, unknown> | undefined;
  let removedShortTermDetails = false;
  const defaultListing = listing();
  const transaction = async (callback: (tx: unknown) => Promise<unknown>) =>
    callback({
      listing: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          createdData = data;
          return listing({
            ...data,
            longTermDetails: {
              bedrooms: 2,
              bathrooms: 1,
              floorAreaSqft: "950.00",
              securityDeposit: null,
            },
            media: [],
            amenities: [],
          });
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          updatedData = data;
          return {};
        },
        findUniqueOrThrow: async () => defaultListing,
      },
      longTermDetails: { upsert: async () => ({}) },
      shortTermDetails: {
        deleteMany: async () => {
          removedShortTermDetails = true;
          return { count: 0 };
        },
      },
    });
  const fakeDatabase = {
    user: {
      findUnique: async () => ({
        id: "user-1",
        isActive: true,
        roles: [{ role: "PROVIDER" }],
        providerProfile: provider,
      }),
    },
    listing: {
      findMany: async (args: { where: Record<string, unknown> }) => {
        query = args.where;
        findManyArgs = args;
        return [defaultListing];
      },
      count: async () => 41,
      findFirst: async () => defaultListing,
      findUnique: async () => ({ ...defaultListing, status: "DRAFT" }),
    },
    $transaction: transaction,
    ...overrides,
  } as unknown as PrismaClient;
  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = "clerk-user-1";
    next();
  };
  return {
    router: createListingsRouter(fakeDatabase, authenticate),
    getQuery: () => query,
    getFindManyArgs: () => findManyArgs,
    getCreatedData: () => createdData,
    getUpdatedData: () => updatedData,
    didRemoveShortTermDetails: () => removedShortTermDetails,
  };
}

async function request(
  router: Awaited<ReturnType<typeof setup>>["router"],
  method: string,
  url: string,
  body?: unknown,
) {
  return new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    const req = {
      method,
      url,
      originalUrl: url,
      baseUrl: "",
      headers: {},
      body,
      query: Object.fromEntries(new URLSearchParams(url.split("?")[1] ?? "")),
      params: {},
      app: {},
    } as unknown as Request;
    let status = 200;
    const res = {
      locals: {} as Record<string, unknown>,
      status(code: number) {
        status = code;
        return this;
      },
      json(responseBody: unknown) {
        resolve({ status, body: responseBody });
        return this;
      },
      end() {
        resolve({ status, body: undefined });
        return this;
      },
    } as unknown as Response;
    const dispatch = router as unknown as (
      request: Request,
      response: Response,
      next: NextFunction,
    ) => void;
    dispatch(req, res, ((error?: unknown) =>
      error ? reject(error) : resolve({ status, body: undefined })) as NextFunction);
  });
}

test("public listings filter by public map bounds and omit exact coordinates", async () => {
  const { router, getQuery } = await setup();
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

test("public listing detail omits exact coordinate fields", async () => {
  const { router } = await setup();
  const result = await request(router, "GET", "/b1000000-0000-4000-8000-000000000001");
  assert.equal(result.status, 200);
  const serialized = JSON.stringify(result.body);
  assert.equal(serialized.includes('"latitude"'), false);
  assert.equal(serialized.includes('"longitude"'), false);
  assert.match(serialized, /publicLongitude/);
});

test("public listing detail returns 404 for a malformed ID without querying the database", async () => {
  const { router } = await setup();
  const result = await request(router, "GET", "/not-a-uuid");
  assert.equal(result.status, 404);
  assert.equal((result.body as { error: { code: string } }).error.code, "LISTING_NOT_FOUND");
});

test("public listings accept a comma-separated property type filter", async () => {
  const { router, getQuery } = await setup();
  const result = await request(router, "GET", "/?propertyType=VENUE,HALL");
  assert.equal(result.status, 200);
  assert.deepEqual((getQuery() as { propertyType: unknown }).propertyType, {
    in: ["VENUE", "HALL"],
  });
});

test("public listings reject an unknown property type and inverted bounds", async () => {
  const { router } = await setup();
  assert.equal((await request(router, "GET", "/?propertyType=CASTLE")).status, 400);
  assert.equal((await request(router, "GET", "/?north=24&south=23&east=90&west=91")).status, 400);
});

test("public listing route rejects incomplete map bounds", async () => {
  const { router, getQuery } = await setup();
  const result = await request(router, "GET", "/?north=24&south=23");
  assert.equal(result.status, 400);
  assert.equal(getQuery(), undefined);
});

test("provider GET /me returns exact coordinates only in the authenticated owner response", async () => {
  const { router } = await setup();
  const result = await request(router, "GET", "/me");
  assert.equal(result.status, 200);
  const response = result.body as { data: Array<Record<string, unknown>> };
  // Decimal columns are serialized as JSON numbers by the shared serializer.
  assert.equal(response.data[0]?.latitude, 23.7925123);
  assert.equal(response.data[0]?.publicLatitude, 23.7931);
});

test("provider creation forces long-term DRAFT defaults and ignores client authority fields", async () => {
  const { router, getCreatedData } = await setup();
  const result = await request(router, "POST", "/", {
    title: "New home",
    description: "A quiet home",
    propertyType: "APARTMENT",
    address: "12 Lake Road",
    city: "Dhaka",
    area: "Gulshan",
    latitude: 23.7925123,
    longitude: 90.4078123,
    price: "30000",
    bedrooms: 2,
    bathrooms: 1,
    floorAreaSqft: "800",
    furnished: false,
    availableFrom: "2026-12-15",
    providerId: "attacker",
    status: "PUBLISHED",
    listingType: "SHORT_TERM",
    currency: "USD",
    publishedAt: "2026-01-01",
  });
  assert.equal(result.status, 201);
  const data = getCreatedData() as Record<string, unknown>;
  assert.equal(data.status, "DRAFT");
  assert.equal(data.listingType, "LONG_TERM");
  assert.equal(data.currency, "BDT");
  assert.equal(data.publishedAt, null);
  assert.equal(data.providerId, provider.id);
  assert.ok(data.publicLatitude !== data.latitude || data.publicLongitude !== data.longitude);
});

test("provider PATCH rejects listings owned by another provider", async () => {
  const { router } = await setup({
    listing: {
      findUnique: async () => ({ ...listing(), providerId: "another-provider", status: "DRAFT" }),
    },
  });
  const result = await request(router, "PATCH", "/listing-1", {});
  assert.equal(result.status, 403);
  assert.equal((result.body as { error: { code: string } }).error.code, "FORBIDDEN");
});

test("provider PATCH rejects published listings as not editable", async () => {
  const { router } = await setup({
    listing: { findUnique: async () => ({ ...listing(), status: "PUBLISHED" }) },
  });
  const result = await request(router, "PATCH", "/listing-1", {});
  assert.equal(result.status, 409);
  assert.equal((result.body as { error: { code: string } }).error.code, "LISTING_NOT_EDITABLE");
});

test("provider PATCH rejects archived listings as not editable", async () => {
  const { router } = await setup({
    listing: {
      findUnique: async () => ({ ...listing(), status: "ARCHIVED", archivedAt: new Date() }),
    },
  });
  const result = await request(router, "PATCH", "/listing-1", {});
  assert.equal(result.status, 409);
  assert.equal((result.body as { error: { code: string } }).error.code, "LISTING_NOT_EDITABLE");
});

test("provider PATCH updates the long-term subtype and removes any short-term subtype atomically", async () => {
  const { router, didRemoveShortTermDetails } = await setup();
  const result = await request(router, "PATCH", "/listing-1", {
    title: "Updated home",
    description: "A quiet home",
    propertyType: "APARTMENT",
    address: "12 Lake Road",
    city: "Dhaka",
    area: "Gulshan",
    latitude: 23.7925123,
    longitude: 90.4078123,
    price: "30000",
    bedrooms: 2,
    bathrooms: 1,
    floorAreaSqft: "800",
    furnished: false,
    availableFrom: "2026-12-15",
  });
  assert.equal(result.status, 200);
  assert.equal(didRemoveShortTermDetails(), true);
});

const SUBMIT_ID = "3f0c2b4e-8d1a-4c5b-9e7f-1a2b3c4d5e6f";

function submitSetup(status: string, extra: Record<string, unknown> = {}, count = 1) {
  let updateArgs: { where: Record<string, unknown>; data: Record<string, unknown> } | undefined;
  const ready = setup({
    listing: {
      findUnique: async () => ({
        ...listing({ id: SUBMIT_ID }),
        status,
        archivedAt: null,
        ...extra,
      }),
      updateMany: async (args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        updateArgs = args;
        return { count };
      },
      findUniqueOrThrow: async () =>
        listing({ id: SUBMIT_ID, status: "PENDING_REVIEW", publishedAt: null }),
    },
  });
  return { ready, getUpdateArgs: () => updateArgs };
}

for (const status of ["DRAFT", "REJECTED"]) {
  test(`provider submit moves a ${status} long-term listing to PENDING_REVIEW`, async () => {
    const { ready, getUpdateArgs } = submitSetup(status);
    const result = await request((await ready).router, "POST", `/${SUBMIT_ID}/submit`);
    assert.equal(result.status, 200);
    assert.equal((result.body as { data: { status: string } }).data.status, "PENDING_REVIEW");
    assert.deepEqual(getUpdateArgs()?.data, { status: "PENDING_REVIEW", publishedAt: null });
    assert.deepEqual(getUpdateArgs()?.where, {
      id: SUBMIT_ID,
      status: { in: ["DRAFT", "REJECTED"] },
      archivedAt: null,
    });
  });
}

test("provider submit rejects published, pending and archived listings", async () => {
  for (const [status, extra] of [
    ["PUBLISHED", {}],
    ["PENDING_REVIEW", {}],
    ["DRAFT", { archivedAt: new Date() }],
  ] as const) {
    const { ready, getUpdateArgs } = submitSetup(status, extra);
    const result = await request((await ready).router, "POST", `/${SUBMIT_ID}/submit`);
    assert.equal(result.status, 409);
    assert.equal(
      (result.body as { error: { code: string } }).error.code,
      "LISTING_NOT_SUBMITTABLE",
    );
    assert.equal(getUpdateArgs(), undefined);
  }
});

test("provider submit returns 409 when the status changed before the write", async () => {
  const { ready } = submitSetup("DRAFT", {}, 0);
  const result = await request((await ready).router, "POST", `/${SUBMIT_ID}/submit`);
  assert.equal(result.status, 409);
});

test("provider submit rejects other providers' listings, short-term listings and malformed IDs", async () => {
  const other = submitSetup("DRAFT", { providerId: "another-provider" });
  assert.equal(
    (await request((await other.ready).router, "POST", `/${SUBMIT_ID}/submit`)).status,
    403,
  );
  const shortTerm = submitSetup("DRAFT", { listingType: "SHORT_TERM" });
  assert.equal(
    (await request((await shortTerm.ready).router, "POST", `/${SUBMIT_ID}/submit`)).status,
    404,
  );
  const malformed = submitSetup("DRAFT");
  assert.equal(
    (await request((await malformed.ready).router, "POST", "/not-a-uuid/submit")).status,
    404,
  );
  assert.equal(
    other.getUpdateArgs() ?? shortTerm.getUpdateArgs() ?? malformed.getUpdateArgs(),
    undefined,
  );
});

test("provider PATCH keeps the public coordinate stable when the exact location is unchanged", async () => {
  const { router, getUpdatedData } = await setup();
  const result = await request(router, "PATCH", "/listing-1", {
    title: "Updated home",
    description: "A quiet home",
    propertyType: "APARTMENT",
    address: "12 Lake Road",
    city: "Dhaka",
    area: "Gulshan",
    latitude: 23.7925123,
    longitude: 90.4078123,
    price: "30000",
    bedrooms: 2,
    bathrooms: 1,
    floorAreaSqft: "800",
    furnished: false,
    availableFrom: "2026-12-15",
  });
  assert.equal(result.status, 200);
  const data = getUpdatedData() as Record<string, number>;
  assert.equal(data.publicLatitude, 23.7931);
  assert.equal(data.publicLongitude, 90.4069);
});

test("customer accounts cannot access provider listings", async () => {
  const { router } = await setup({
    user: {
      findUnique: async () => ({
        id: "user-1",
        isActive: true,
        roles: [{ role: "CUSTOMER" }],
        providerProfile: null,
      }),
    },
  });
  const result = await request(router, "GET", "/me");
  assert.equal(result.status, 403);
  assert.equal((result.body as { error: { code: string } }).error.code, "FORBIDDEN");
});

// ---- Module 2: unified search, sorting and pagination ----

test("public listings return a pagination envelope with defaults (page 1, 20 per page, newest first)", async () => {
  const { router, getFindManyArgs } = await setup();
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
  const { router, getFindManyArgs } = await setup();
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
  const { router, getQuery } = await setup();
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
  const { router, getQuery } = await setup();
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
