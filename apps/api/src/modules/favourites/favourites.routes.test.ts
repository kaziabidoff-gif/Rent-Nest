import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const PUBLISHED_ID = "b1000000-0000-4000-8000-000000000007";
const DRAFT_ID = "b1000000-0000-4000-8000-000000000099";

function listingRow(id: string) {
  return {
    id,
    providerId: "provider-1",
    title: "Event Space in Gulshan",
    description: "Demo venue",
    listingType: "SHORT_TERM",
    propertyType: "VENUE",
    status: "PUBLISHED",
    address: "Gulshan 2",
    city: "Dhaka",
    area: "Gulshan 2",
    latitude: 23.7937,
    longitude: 90.4067,
    publicLatitude: 23.7925,
    publicLongitude: 90.4078,
    price: { toString: () => "15000.00" },
    currency: "BDT",
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    longTermDetails: null,
    shortTermDetails: null,
    extraCharges: [],
    media: [],
    amenities: [],
  };
}

type Row = { id: string; userId: string; listingId: string; createdAt: Date };

async function setup(options: { signedIn?: boolean; resolveError?: Error } = {}) {
  const { createFavouritesRouter } = await import("./favourites.routes");
  const rows: Row[] = [
    {
      id: "fav-0",
      userId: "user-other",
      listingId: PUBLISHED_ID,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
  ];
  const calls = { listingLookups: 0, lastFindManyWhere: undefined as unknown };

  const database = {
    listing: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) => {
        calls.listingLookups += 1;
        return where.id === PUBLISHED_ID && where.status === "PUBLISHED"
          ? { id: PUBLISHED_ID }
          : null;
      },
    },
    favorite: {
      findMany: async ({ where }: { where: { userId: string } }) => {
        calls.lastFindManyWhere = where;
        return rows
          .filter((row) => row.userId === where.userId)
          .map((row) => ({ ...row, listing: listingRow(row.listingId) }));
      },
      findUnique: async ({
        where,
      }: {
        where: { userId_listingId: { userId: string; listingId: string } };
      }) =>
        rows.find(
          (row) =>
            row.userId === where.userId_listingId.userId &&
            row.listingId === where.userId_listingId.listingId,
        ) ?? null,
      create: async ({ data }: { data: { userId: string; listingId: string } }) => {
        const row = { id: `fav-${rows.length}`, ...data, createdAt: new Date() };
        rows.push(row);
        return row;
      },
      deleteMany: async ({ where }: { where: { userId: string; listingId: string } }) => {
        const before = rows.length;
        for (let index = rows.length - 1; index >= 0; index -= 1) {
          if (rows[index]?.userId === where.userId && rows[index]?.listingId === where.listingId)
            rows.splice(index, 1);
        }
        return { count: before - rows.length };
      },
    },
  } as unknown as PrismaClient;

  const authenticate: RequestHandler = (_req, res, next) => {
    if (options.signedIn === false) {
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHENTICATED", message: "A valid Clerk session is required." },
      });
      return;
    }
    res.locals.clerkUserId = "clerk-user-1";
    next();
  };
  const resolveUser = async (clerkUserId: string) => {
    if (options.resolveError) throw options.resolveError;
    assert.equal(clerkUserId, "clerk-user-1");
    return { id: "user-1" };
  };

  return { router: createFavouritesRouter(database, authenticate, resolveUser), rows, calls };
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
      query: {},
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
      error ? reject(error) : resolve({ status: 404, body: undefined })) as NextFunction);
  });
}

test("favourites require a signed-in session", async () => {
  const { router } = await setup({ signedIn: false });
  for (const [method, url] of [
    ["GET", "/"],
    ["POST", `/${PUBLISHED_ID}`],
    ["DELETE", `/${PUBLISHED_ID}`],
  ] as const) {
    const result = await request(router, method, url);
    assert.equal(result.status, 401, `${method} ${url}`);
  }
});

test("GET returns only the session user's published favourites", async () => {
  const { router, calls } = await setup();
  const empty = await request(router, "GET", "/");
  assert.equal(empty.status, 200);
  assert.deepEqual((empty.body as { data: unknown[] }).data, []);
  assert.deepEqual(calls.lastFindManyWhere, { userId: "user-1", listing: { status: "PUBLISHED" } });
});

test("POST saves a published listing (201), and saving again is idempotent (200)", async () => {
  const { router, rows } = await setup();
  const first = await request(router, "POST", `/${PUBLISHED_ID}`);
  assert.equal(first.status, 201);
  assert.equal((first.body as { data: { listingId: string; saved: boolean } }).data.saved, true);
  const again = await request(router, "POST", `/${PUBLISHED_ID}`);
  assert.equal(again.status, 200);
  assert.equal(rows.filter((row) => row.userId === "user-1").length, 1);

  const list = await request(router, "GET", "/");
  const data = (
    list.body as { data: Array<{ listingId: string; listing: Record<string, unknown> }> }
  ).data;
  assert.equal(data.length, 1);
  assert.equal(data[0]?.listingId, PUBLISHED_ID);
  assert.equal(data[0]?.listing.price, 15000);
  assert.equal("latitude" in (data[0]?.listing ?? {}), false, "exact coordinates stay private");
});

test("the user comes from the session, never from the request body", async () => {
  const { router, rows } = await setup();
  await request(router, "POST", `/${PUBLISHED_ID}`, { userId: "user-other" });
  assert.equal(rows.filter((row) => row.userId === "user-1").length, 1);
  assert.equal(
    rows.filter((row) => row.userId === "user-other").length,
    1,
    "the other user's favourite is untouched",
  );
});

test("POST returns 404 for unpublished or unknown listings, and for malformed IDs without a lookup", async () => {
  const { router, calls } = await setup();
  assert.equal((await request(router, "POST", `/${DRAFT_ID}`)).status, 404);
  const lookups = calls.listingLookups;
  const malformed = await request(router, "POST", "/not-a-uuid");
  assert.equal(malformed.status, 404);
  assert.equal((malformed.body as { error: { code: string } }).error.code, "LISTING_NOT_FOUND");
  assert.equal(calls.listingLookups, lookups);
});

test("DELETE removes only the session user's favourite and is idempotent", async () => {
  const { router, rows } = await setup();
  await request(router, "POST", `/${PUBLISHED_ID}`);
  const removed = await request(router, "DELETE", `/${PUBLISHED_ID}`);
  assert.equal(removed.status, 200);
  assert.deepEqual((removed.body as { data: unknown }).data, {
    listingId: PUBLISHED_ID,
    saved: false,
  });
  assert.equal((await request(router, "DELETE", `/${PUBLISHED_ID}`)).status, 200);
  assert.equal(rows.length, 1, "only the other user's favourite remains");
  assert.equal(rows[0]?.userId, "user-other");
});

test("user resolution errors are returned with their status", async () => {
  const { AuthServiceError } = await import("../auth/auth.user-service");
  const { router } = await setup({
    resolveError: new AuthServiceError(
      422,
      "EMAIL_REQUIRED",
      "A verified email address is required.",
    ),
  });
  const result = await request(router, "GET", "/");
  assert.equal(result.status, 422);
  assert.equal((result.body as { error: { code: string } }).error.code, "EMAIL_REQUIRED");
});
