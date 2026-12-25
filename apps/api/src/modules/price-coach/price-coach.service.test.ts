import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, RequestHandler, Response as ExpressResponse } from "express";
import type { PrismaClient } from "@prisma/client";
import {
  calculatePriceCoachAnalysis,
  validatePriceCoachRequest,
  type PriceCoachComparable,
} from "./price-coach.service";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const realFetch = globalThis.fetch;
const realAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const realApiToken = process.env.CLOUDFLARE_API_TOKEN;
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realAccountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
  else process.env.CLOUDFLARE_ACCOUNT_ID = realAccountId;
  if (realApiToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
  else process.env.CLOUDFLARE_API_TOKEN = realApiToken;
});

const longTermRequest = {
  listingType: "LONG_TERM",
  propertyType: "APARTMENT",
  city: "Dhaka",
  area: "Gulshan",
  currentPrice: 36000,
  bedrooms: 2,
  floorAreaSqft: 1000,
} as const;

function comparable(
  price: number,
  overrides: Partial<PriceCoachComparable> = {},
): PriceCoachComparable {
  return {
    price,
    area: "Gulshan",
    longTermDetails: { bedrooms: 2, floorAreaSqft: 1000 },
    shortTermDetails: null,
    ...overrides,
  };
}

function cloudflareResponse(text: string, success = true): globalThis.Response {
  return new Response(JSON.stringify({ success, result: { response: text }, errors: [] }), {
    status: 200,
  });
}

function appDatabase(comparables: PriceCoachComparable[], roles = ["PROVIDER"]) {
  let findManyArgs: Record<string, unknown> | undefined;
  const database = {
    user: {
      findUnique: async () => ({
        id: "user-1",
        isActive: true,
        roles: roles.map((role) => ({ role })),
        providerProfile: roles.includes("PROVIDER")
          ? { id: "provider-1", verificationStatus: "VERIFIED" }
          : null,
      }),
    },
    listing: {
      findMany: async (args: Record<string, unknown>) => {
        findManyArgs = args;
        return comparables;
      },
    },
  } as unknown as PrismaClient;
  return { database, getFindManyArgs: () => findManyArgs };
}

async function postPriceCoach(database: PrismaClient, body: unknown) {
  const { createPriceCoachRouter } = await import("./price-coach.routes");
  const { createGenerationLimit } = await import("../listings/listings.generation-limit");
  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = "clerk-user-1";
    next();
  };
  const router = createPriceCoachRouter(database, authenticate, createGenerationLimit());
  return new Promise<{
    status: number;
    body: { success: boolean; data?: Record<string, unknown>; error?: { code: string } };
  }>((resolve, reject) => {
    const url = "/price-coach";
    const req = {
      method: "POST",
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
      locals: {},
      status(code: number) {
        status = code;
        return this;
      },
      json(responseBody: never) {
        resolve({ status, body: responseBody });
        return this;
      },
    } as unknown as ExpressResponse;
    (
      router as unknown as (request: Request, response: ExpressResponse, next: NextFunction) => void
    )(req, res, ((error?: unknown) =>
      error ? reject(error) : resolve({ status, body: { success: false } })) as NextFunction);
  });
}

test("validates listing scope and requires session length for per-session pricing", () => {
  const valid = validatePriceCoachRequest(longTermRequest);
  assert.equal(valid.errors.length, 0);
  assert.equal(valid.data?.listingType, "LONG_TERM");

  const missingSessionLength = validatePriceCoachRequest({
    listingType: "SHORT_TERM",
    city: "Dhaka",
    category: "SPORTS_TURF",
    pricingUnit: "SESSION",
    durationUnit: "HOUR",
  });
  assert.deepEqual(
    missingSessionLength.errors.map((error) => error.field),
    ["sessionDurationMinutes"],
  );
});

test("calculates quartiles from area and size-matched long-term asking prices", () => {
  const comps = [10000, 20000, 30000, 40000, 50000].map((price) => comparable(price));
  const result = calculatePriceCoachAnalysis(longTermRequest, comps);
  assert.equal(result.sufficientData, true);
  if (!result.sufficientData) return;
  assert.equal(result.comparableCount, 5);
  assert.equal(result.locationScope, "AREA");
  assert.deepEqual(
    [result.lowerTypicalPrice, result.medianPrice, result.upperTypicalPrice],
    [20000, 30000, 40000],
  );
  assert.equal(result.currentPriceDeltaPercent, 20);
  assert.ok(result.basis.includes("same bedroom count"));
  assert.ok(result.basis.includes("similar floor area"));
});

test("falls back to city-level comparisons when too few area listings exist", () => {
  const comps = [
    comparable(20000, { area: "Gulshan" }),
    comparable(22000, { area: "Gulshan" }),
    comparable(24000, { area: "Banani" }),
    comparable(26000, { area: "Banani" }),
    comparable(28000, { area: "Dhanmondi" }),
  ];
  const result = calculatePriceCoachAnalysis(
    { ...longTermRequest, currentPrice: undefined },
    comps,
  );
  assert.equal(result.sufficientData, true);
  assert.equal(result.locationScope, "CITY");
  assert.equal(result.comparableCount, 5);
  assert.deepEqual(result.basis, ["same city", "same bedroom count", "similar floor area"]);
});

test("returns an explicit insufficient-data result instead of inventing a range", () => {
  const result = calculatePriceCoachAnalysis(longTermRequest, [
    comparable(20000),
    comparable(30000),
  ]);
  assert.equal(result.sufficientData, false);
  assert.equal(result.comparableCount, 2);
  assert.equal(result.medianPrice, null);
});

test("short-term comparisons use matching capacity when enough listings exist", () => {
  const input = {
    listingType: "SHORT_TERM",
    city: "Dhaka",
    area: "Dhanmondi",
    category: "SPORTS_TURF",
    pricingUnit: "HOUR",
    durationUnit: "HOUR",
    capacity: 100,
  } as const;
  const comps = [1000, 2000, 3000, 4000].map((price) =>
    comparable(price, {
      area: "Dhanmondi",
      longTermDetails: null,
      shortTermDetails: { capacity: 110 },
    }),
  );
  const result = calculatePriceCoachAnalysis(input, comps);
  assert.equal(result.sufficientData, true);
  if (!result.sufficientData) return;
  assert.equal(result.comparableCount, 4);
  assert.equal(result.medianPrice, 2500);
  assert.ok(result.basis.includes("similar capacity"));
});

test("price coach route uses only other providers' published BDT comps and returns a grounded Workers AI insight", async () => {
  process.env.CLOUDFLARE_ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
  process.env.CLOUDFLARE_API_TOKEN = "test-cloudflare-token";
  let modelCalls = 0;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    modelCalls += 1;
    assert.equal(
      String(url),
      "https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/meta/llama-3.1-8b-instruct",
    );
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-cloudflare-token");
    const body = JSON.parse(String(init?.body)) as {
      prompt: string;
      max_tokens: number;
      temperature: number;
    };
    assert.equal(body.max_tokens, 256);
    assert.equal(body.temperature, 0.2);
    assert.match(body.prompt, /published asking prices, not completed transactions/);
    assert.match(body.prompt, /"medianPrice":30000/);
    return cloudflareResponse(
      "Your range reflects similar published rentals, not completed deals.",
    );
  }) as typeof fetch;
  const { database, getFindManyArgs } = appDatabase(
    [10000, 20000, 30000, 40000, 50000].map((price) => comparable(price)),
  );
  const result = await postPriceCoach(database, longTermRequest);
  assert.equal(result.status, 200);
  assert.equal(modelCalls, 1);
  assert.equal(result.body.data?.medianPrice, 30000);
  assert.equal(
    result.body.data?.insight,
    "Your range reflects similar published rentals, not completed deals.",
  );
  const args = getFindManyArgs() as { where: Record<string, unknown>; take: number };
  assert.equal(args.take, 500);
  assert.equal(args.where.status, "PUBLISHED");
  assert.equal(args.where.currency, "BDT");
  assert.deepEqual(args.where.providerId, { not: "provider-1" });
});

test("short-term route queries matching category, pricing unit, duration unit, and session length", async () => {
  process.env.CLOUDFLARE_ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
  process.env.CLOUDFLARE_API_TOKEN = "test-cloudflare-token";
  globalThis.fetch = (async () =>
    cloudflareResponse(
      "These are similar hourly asking prices; compare inclusions as well.",
    )) as typeof fetch;
  const { database, getFindManyArgs } = appDatabase(
    [1000, 2000, 3000].map((price) =>
      comparable(price, {
        longTermDetails: null,
        shortTermDetails: { capacity: 50 },
      }),
    ),
  );
  const input = {
    listingType: "SHORT_TERM",
    city: "Dhaka",
    area: "Dhanmondi",
    category: "SPORTS_TURF",
    pricingUnit: "SESSION",
    durationUnit: "HOUR",
    sessionDurationMinutes: 60,
    capacity: 50,
  };
  const result = await postPriceCoach(database, input);
  assert.equal(result.status, 200);
  assert.equal(result.body.data?.unit, "session");
  const where = (
    getFindManyArgs() as { where: { shortTermDetails: { is: Record<string, unknown> } } }
  ).where;
  assert.deepEqual(where.shortTermDetails.is, {
    category: "SPORTS_TURF",
    pricingUnit: "SESSION",
    durationUnit: "HOUR",
    sessionDurationMinutes: 60,
  });
});

test("does not call Workers AI or return a price range for insufficient market data", async () => {
  let modelCalls = 0;
  globalThis.fetch = (async () => {
    modelCalls += 1;
    return cloudflareResponse("Unused.");
  }) as typeof fetch;
  const { database } = appDatabase([comparable(20000), comparable(30000)]);
  const result = await postPriceCoach(database, longTermRequest);
  assert.equal(result.status, 200);
  assert.equal(modelCalls, 0);
  assert.equal(result.body.data?.sufficientData, false);
  assert.equal(result.body.data?.medianPrice, null);
});

test("rejects customers and malformed inputs before reading market data", async () => {
  const customerDb = appDatabase([], ["CUSTOMER"]);
  const forbidden = await postPriceCoach(customerDb.database, longTermRequest);
  assert.equal(forbidden.status, 403);
  assert.equal(customerDb.getFindManyArgs(), undefined);

  const { database, getFindManyArgs } = appDatabase([]);
  const invalid = await postPriceCoach(database, { ...longTermRequest, currentPrice: -1 });
  assert.equal(invalid.status, 400);
  assert.equal(getFindManyArgs(), undefined);
});

test("reports missing Cloudflare configuration explicitly when comparable data exists", async () => {
  delete process.env.CLOUDFLARE_ACCOUNT_ID;
  delete process.env.CLOUDFLARE_API_TOKEN;
  const { database } = appDatabase([10000, 20000, 30000].map((price) => comparable(price)));
  const result = await postPriceCoach(database, longTermRequest);
  assert.equal(result.status, 503);
  assert.equal(result.body.error?.code, "AI_SERVICE_NOT_CONFIGURED");
});

test("rejects unsuccessful Cloudflare Workers AI responses", async () => {
  process.env.CLOUDFLARE_ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
  process.env.CLOUDFLARE_API_TOKEN = "test-cloudflare-token";
  globalThis.fetch = (async () => cloudflareResponse("", false)) as typeof fetch;
  const { database } = appDatabase([10000, 20000, 30000].map((price) => comparable(price)));
  const result = await postPriceCoach(database, longTermRequest);
  assert.equal(result.status, 502);
  assert.equal(result.body.error?.code, "AI_PRICE_COACH_FAILED");
});
