import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response, NextFunction } from "express";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

import { activeCategories, classify, resolveCategories } from "./neighbourhood.categories";
import {
  buildAroundQuery,
  buildBoundsQuery,
  OverpassProvider,
  parseElements,
  UpstreamUnavailableError,
  type InsightsProvider,
  type RawPlace,
} from "./neighbourhood.overpass";
import { createNeighbourhoodService, snapBounds } from "./neighbourhood.service";
import { haversineMeters, walkingMinutes } from "./neighbourhood.travel";
import { StaleCache } from "../../core/stale-cache";

const ORIGIN = { latitude: 23.7931, longitude: 90.4069 };

function place(id: string, lat: number, lon: number, extra: Partial<RawPlace> = {}): RawPlace {
  return {
    id: `node/${id}`,
    sourceId: id,
    name: `Place ${id}`,
    nameBn: null,
    category: "food",
    subtype: "cafe",
    subtypeLabel: "Cafe",
    latitude: lat,
    longitude: lon,
    address: null,
    ...extra,
  };
}

function fakeProvider(places: RawPlace[] | Error) {
  const calls = { around: 0, bounds: 0 };
  const provider: InsightsProvider = {
    async fetchAround() {
      calls.around += 1;
      if (places instanceof Error) throw places;
      return places;
    },
    async fetchBounds() {
      calls.bounds += 1;
      if (places instanceof Error) throw places;
      return { places, truncated: false };
    },
  };
  return { provider, calls };
}

test("haversine: zero, one degree of latitude, Dhaka sample", () => {
  assert.equal(haversineMeters(23.79, 90.4, 23.79, 90.4), 0);
  assert.ok(Math.abs(haversineMeters(0, 0, 1, 0) - 111_195) / 111_195 < 0.005);
  const d = haversineMeters(23.7931, 90.4069, 23.7967, 90.4069); // ~0.0036° latitude ≈ 400 m
  assert.ok(d > 395 && d < 405, String(d));
});

test("walking minutes follow the spec examples and honour changed config", () => {
  assert.equal(walkingMinutes(0), 1);
  assert.equal(walkingMinutes(80), 2);
  assert.equal(walkingMinutes(400), 7);
  assert.equal(walkingMinutes(1000), 16);
  assert.equal(walkingMinutes(1000, { WALKING_SPEED_M_PER_MIN: 100, ROUTE_FACTOR: 1 }), 10);
});

test("around query is built from validated tokens and numbers only", () => {
  const query = buildAroundQuery(ORIGIN, 1000, activeCategories());
  assert.match(query, /^\[out:json\]\[timeout:20\]/);
  assert.ok(
    query.includes(
      'nwr["amenity"~"^(restaurant|cafe|fast_food|food_court)$"](around:1000,23.7931000,90.4069000);',
    ),
  );
  assert.ok(query.includes('nwr["station"~"^(subway)$"]'));
  assert.ok(query.endsWith("out center tags 600;"));
  assert.ok(!query.includes("leisure")); // recreation is inactive
  assert.throws(() => buildAroundQuery({ latitude: NaN, longitude: 1 }, 1000, activeCategories()));
  assert.throws(() => buildAroundQuery(ORIGIN, 1000.5, activeCategories()));
  assert.ok(
    buildBoundsQuery(
      { north: 24, south: 23.9, east: 90.5, west: 90.4 },
      activeCategories(),
    ).includes("(23.9000000,90.4000000,24.0000000,90.5000000)"),
  );
});

test("parser handles ways, missing coordinates, duplicates, multi-match, long names and Bangla", () => {
  const long = "x".repeat(300);
  const places = parseElements(
    [
      {
        type: "node",
        id: 1,
        lat: 23.79,
        lon: 90.4,
        tags: {
          amenity: "cafe",
          name: "Star",
          "name:bn": "স্টার",
          "addr:street": "Road 11",
          "addr:housenumber": "4",
        },
      },
      {
        type: "way",
        id: 2,
        center: { lat: 23.8, lon: 90.41 },
        tags: { amenity: "hospital", name: long },
      },
      { type: "node", id: 3, tags: { amenity: "cafe" } },
      { type: "node", id: 1, lat: 23.79, lon: 90.4, tags: { amenity: "cafe" } },
      {
        type: "node",
        id: 4,
        lat: 23.79,
        lon: 90.4,
        tags: { amenity: "restaurant", shop: "chemist" },
      },
      { type: "node", id: 5, lat: 23.79, lon: 90.4, tags: { amenity: "unknown_thing" } },
      {
        type: "node",
        id: 6,
        lat: 23.79,
        lon: 90.4,
        tags: {
          amenity: "place_of_worship",
          religion: "muslim",
          "name:en": "Central Mosque",
          name: "মসজিদ",
        },
      },
    ],
    activeCategories(),
  );
  assert.deepEqual(
    places.map((p) => p.id),
    ["node/1", "way/2", "node/4", "node/6"],
  );
  assert.equal(places[0].nameBn, "স্টার");
  assert.equal(places[0].address, "4 Road 11");
  assert.equal(places[1].category, "health");
  assert.equal(places[1].name?.length, 120);
  assert.equal(places[2].category, "food"); // first matching category by order
  assert.equal(places[3].subtypeLabel, "Mosque");
  assert.equal(places[3].name, "Central Mosque");
  assert.equal(classify({ amenity: "bank" })?.category.id, "finance");
});

test("category aliases and unknown ids", () => {
  assert.deepEqual(
    resolveCategories(["healthcare", "shopping", "food"]).categories.map((c) => c.id),
    ["food", "groceries", "health"],
  );
  assert.deepEqual(resolveCategories(["recreation"]).categories, []);
  assert.deepEqual(resolveCategories(["nope", "food"]).invalid, ["nope"]);
});

test("stale cache: fresh, expired-but-stale, gone, eviction", async () => {
  const cache = new StaleCache<number>(20, 40, 2);
  cache.set("a", 1);
  assert.equal(cache.get("a")?.fresh, true);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(cache.get("a")?.fresh, false);
  assert.equal(cache.get("a")?.value, 1);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(cache.get("a"), undefined);
  cache.set("x", 1);
  cache.set("y", 2);
  cache.set("z", 3);
  assert.equal(cache.get("x"), undefined);
  assert.equal(cache.size, 2);
});

test("insights: distances, radius filter, sorting, counts, caps and empty categories", async () => {
  const near = place("1", 23.7935, 90.4072);
  const far = place("2", 23.81, 90.4069); // ~1.9 km, beyond 1000 m
  const many = Array.from({ length: 20 }, (_, i) =>
    place(`m${i}`, 23.7931 + (i + 1) * 0.0002, 90.4069, {
      category: "health",
      subtype: "pharmacy",
      subtypeLabel: "Pharmacy",
    }),
  );
  const { provider } = fakeProvider([far, near, ...many]);
  const service = createNeighbourhoodService(provider);
  const result = await service.getInsightsAround(ORIGIN, 1000, activeCategories());
  assert.deepEqual(
    result.categories.map((c) => c.id),
    ["food", "groceries", "health", "education", "worship", "transport", "finance"],
  );
  const food = result.categories[0];
  assert.equal(food.count, 1);
  assert.equal(food.places[0].id, "node/1");
  assert.equal(Number.isInteger(food.places[0].distanceMeters), true);
  assert.equal(food.places[0].walkingMinutes, walkingMinutes(food.places[0].distanceMeters));
  assert.equal(result.categories[1].count, 0);
  assert.equal(result.categories[1].nearestMeters, null);
  const health = result.categories[2];
  assert.equal(health.count, 20);
  assert.equal(health.places.length, 15);
  assert.ok(
    health.places.every((p, i, all) => i === 0 || all[i - 1].distanceMeters <= p.distanceMeters),
  );
  assert.equal(result.stale, false);
});

test("cache: second request makes no provider call; concurrent requests share one", async () => {
  const { provider, calls } = fakeProvider([place("1", 23.7935, 90.4072)]);
  const service = createNeighbourhoodService(provider);
  await Promise.all([
    service.getInsightsAround(ORIGIN, 1000, activeCategories()),
    service.getInsightsAround(ORIGIN, 1000, activeCategories()),
  ]);
  assert.equal(calls.around, 1);
  await service.getInsightsAround(ORIGIN, 1000, activeCategories());
  assert.equal(calls.around, 1);
});

test("stale-on-failure and 503 when nothing is cached", async () => {
  const failing = fakeProvider(new UpstreamUnavailableError("down"));
  await assert.rejects(
    createNeighbourhoodService(failing.provider).getInsightsAround(
      ORIGIN,
      1000,
      activeCategories(),
    ),
    UpstreamUnavailableError,
  );

  process.env.INSIGHTS_CACHE_TTL_MS = "5";
  try {
    let fail = false;
    const provider: InsightsProvider = {
      async fetchAround() {
        if (fail) throw new UpstreamUnavailableError("down");
        return [place("1", 23.7935, 90.4072)];
      },
      async fetchBounds() {
        return { places: [], truncated: false };
      },
    };
    const service = createNeighbourhoodService(provider);
    await service.getInsightsAround(ORIGIN, 1000, activeCategories());
    await new Promise((r) => setTimeout(r, 15));
    fail = true;
    const result = await service.getInsightsAround(ORIGIN, 1000, activeCategories());
    assert.equal(result.stale, true);
    assert.equal(result.categories[0].count, 1);
  } finally {
    delete process.env.INSIGHTS_CACHE_TTL_MS;
  }
});

test("bounds are snapped outward and the result is filtered to the exact bounds", async () => {
  assert.deepEqual(snapBounds({ north: 23.801, south: 23.7931, east: 90.4112, west: 90.4069 }), {
    north: 23.81,
    south: 23.79,
    east: 90.42,
    west: 90.4,
  });
  const { provider, calls } = fakeProvider([
    place("in", 23.795, 90.405),
    place("out", 23.7905, 90.4005),
  ]);
  const service = createNeighbourhoodService(provider);
  const cats = resolveCategories(["food"]).categories;
  const a = await service.getFacilitiesInBounds(
    { north: 23.8, south: 23.792, east: 90.41, west: 90.402 },
    cats,
    ORIGIN,
  );
  assert.deepEqual(
    a.items.map((i) => i.id),
    ["node/in"],
  );
  assert.ok(a.items[0].distanceMeters !== null && a.items[0].walkingMinutes !== null);
  const b = await service.getFacilitiesInBounds(
    { north: 23.799, south: 23.7915, east: 90.409, west: 90.4015 },
    cats,
  );
  assert.equal(calls.bounds, 1); // nearby pan reuses the snapped cache entry
  assert.equal(b.items.length, 1);
  assert.equal(b.items[0].distanceMeters, null);
});

test("OverpassProvider posts a form body, retries once on 429, never needs real network", async () => {
  const original = globalThis.fetch;
  const seen: Array<{ url: string; body: string }> = [];
  let n = 0;
  globalThis.fetch = (async (url: string, init: { body: string }) => {
    seen.push({ url, body: init.body });
    n += 1;
    if (n === 1) return new Response("busy", { status: 429 });
    return new Response(
      JSON.stringify({
        elements: [
          { type: "node", id: 9, lat: 23.7935, lon: 90.4072, tags: { amenity: "cafe", name: "A" } },
        ],
      }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;
  try {
    const provider = new OverpassProvider({ urls: ["https://overpass.test/api"], retryDelayMs: 1 });
    const places = await provider.fetchAround(ORIGIN, 1000, activeCategories());
    assert.equal(places.length, 1);
    assert.equal(seen.length, 2);
    assert.ok(seen[0].body.startsWith("data="));
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "banned" }), {
        status: 200,
      })) as unknown as typeof fetch;
    await assert.rejects(
      provider.fetchAround(ORIGIN, 1000, activeCategories()),
      UpstreamUnavailableError,
    );
    globalThis.fetch = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    await assert.rejects(
      provider.fetchAround(ORIGIN, 1000, activeCategories()),
      UpstreamUnavailableError,
    );
  } finally {
    globalThis.fetch = original;
  }
});

// ---- routes ----
const LISTING_ID = "11111111-1111-4111-8111-111111111111";

async function call(router: unknown, url: string) {
  return new Promise<{ status: number; body: unknown; headers: Record<string, string> }>(
    (resolve, reject) => {
      const [path, qs = ""] = url.split("?");
      const req = {
        method: "GET",
        url,
        originalUrl: url,
        baseUrl: "",
        path,
        headers: {},
        query: Object.fromEntries(new URLSearchParams(qs)),
        params: {},
        ip: `t-${Math.random()}`,
        app: {},
      } as unknown as Request;
      let status = 200;
      const headers: Record<string, string> = {};
      const res = {
        locals: {},
        status(code: number) {
          status = code;
          return this;
        },
        setHeader(k: string, v: string) {
          headers[k] = String(v);
          return this;
        },
        json(body: unknown) {
          resolve({ status, body, headers });
          return this;
        },
      } as unknown as Response;
      (router as (a: Request, b: Response, c: NextFunction) => void)(req, res, ((e?: unknown) =>
        e ? reject(e) : resolve({ status: 404, body: undefined, headers })) as NextFunction);
    },
  );
}

async function routerWith(
  row: Record<string, unknown> | null,
  places: RawPlace[] | Error = [place("1", 23.7935, 90.4072)],
) {
  const { createNeighbourhoodRouter } = await import("./neighbourhood.routes");
  const selects: unknown[] = [];
  const db = {
    listing: {
      findFirst: async (args: { select: unknown }) => {
        selects.push(args.select);
        return row;
      },
    },
  } as unknown as PrismaClient;
  const fake = fakeProvider(places);
  return {
    router: createNeighbourhoodRouter(db, createNeighbourhoodService(fake.provider)),
    selects,
    calls: fake.calls,
  };
}

test("OverpassProvider treats blank settings as unset and has a second server by default", async () => {
  const original = globalThis.fetch;
  const names = [
    "OVERPASS_URL",
    "OVERPASS_FALLBACK_URLS",
    "OVERPASS_USER_AGENT",
    "GEOCODING_USER_AGENT",
  ];
  const before = names.map((name) => process.env[name]);
  for (const name of names) process.env[name] = "";
  const calls: Array<{ url: string; agent: string }> = [];
  globalThis.fetch = (async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, agent: init.headers["User-Agent"]! });
    return url.includes("overpass-api.de")
      ? new Response("refused", { status: 406 })
      : Response.json({ elements: [] });
  }) as unknown as typeof fetch;
  try {
    await new OverpassProvider().fetchAround(
      { latitude: 23.75, longitude: 90.38 },
      500,
      activeCategories(),
    );
    assert.deepEqual(calls, [
      { url: "https://overpass-api.de/api/interpreter", agent: "RentAndNest/1.0" },
      { url: "https://overpass.openstreetmap.fr/api/interpreter", agent: "RentAndNest/1.0" },
    ]);
  } finally {
    globalThis.fetch = original;
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    });
  }
});

test("insights route: success, privacy of response and select", async () => {
  const { router, selects } = await routerWith({
    id: LISTING_ID,
    publicLatitude: "23.7931000",
    publicLongitude: "90.4069000",
    latitude: 23.7925123,
    longitude: 90.4078123,
  });
  const result = await call(router, `/listings/${LISTING_ID}/insights`);
  assert.equal(result.status, 200);
  const data = (result.body as { data: { status: string; categories: unknown[]; origin: unknown } })
    .data;
  assert.equal(data.status, "ok");
  assert.equal(data.categories.length, 7);
  const text = JSON.stringify(result.body);
  assert.ok(!text.includes("23.7925123") && !text.includes("90.4078123"));
  assert.deepEqual(selects[0], { id: true, publicLatitude: true, publicLongitude: true });
});

test("insights route: no_location makes no provider call; 404; 400 codes; 503", async () => {
  const noLoc = await routerWith({ id: LISTING_ID, publicLatitude: null, publicLongitude: null });
  const r1 = await call(noLoc.router, `/listings/${LISTING_ID}/insights`);
  assert.equal((r1.body as { data: { status: string } }).data.status, "no_location");
  assert.equal(noLoc.calls.around, 0);

  const missing = await routerWith(null);
  assert.equal((await call(missing.router, `/listings/${LISTING_ID}/insights`)).status, 404);
  assert.equal((await call(missing.router, `/listings/not-a-uuid/insights`)).status, 404);

  const ok = await routerWith({
    id: LISTING_ID,
    publicLatitude: "23.7931",
    publicLongitude: "90.4069",
  });
  const code = async (q: string) =>
    (
      (await call(ok.router, `/listings/${LISTING_ID}/insights${q}`)).body as {
        error?: { code: string };
      }
    ).error?.code;
  assert.equal(await code("?radius=777"), "INVALID_RADIUS");
  assert.equal(await code("?categories=bogus"), "INVALID_CATEGORY");

  const down = await routerWith(
    { id: LISTING_ID, publicLatitude: "23.7931", publicLongitude: "90.4069" },
    new UpstreamUnavailableError("x"),
  );
  const r = await call(down.router, `/listings/${LISTING_ID}/insights`);
  assert.equal(r.status, 503);
  assert.equal((r.body as { error: { code: string } }).error.code, "INSIGHTS_UNAVAILABLE");
});

test("facilities route: aliases, bounds span cap, origin validation, categories catalogue", async () => {
  const { router } = await routerWith(null);
  const base = "north=23.8&south=23.79&east=90.41&west=90.4";
  const ok = await call(router, `/map/facilities?${base}&categories=healthcare,food`);
  assert.equal(ok.status, 200);
  assert.equal((ok.body as { data: { items: unknown[] } }).data.items.length, 1);
  const err = async (q: string) =>
    ((await call(router, `/map/facilities?${q}`)).body as { error?: { code: string } }).error?.code;
  assert.equal(await err("north=24&south=23&east=91&west=90&categories=food"), "INVALID_BOUNDS");
  assert.equal(await err(`${base}&categories=zzz`), "INVALID_CATEGORY");
  assert.equal(await err(`${base}&categories=food&originLat=23.79`), "INVALID_ORIGIN");
  const empty = await call(router, `/map/facilities?${base}`);
  assert.deepEqual((empty.body as { data: { items: unknown[] } }).data.items, []);

  const cats = await call(router, "/neighbourhood/categories");
  assert.equal(cats.headers["Cache-Control"], "public, max-age=3600");
  assert.equal((cats.body as { data: unknown[] }).data.length, 7);
});

test("rate limit returns 429 with Retry-After", async () => {
  const { createNeighbourhoodRouter } = await import("./neighbourhood.routes");
  const router = createNeighbourhoodRouter(
    {} as PrismaClient,
    createNeighbourhoodService(fakeProvider([]).provider),
  );
  const results: Array<{ status: number; headers: Record<string, string> }> = [];
  for (let i = 0; i < 61; i += 1) {
    const url = "/neighbourhood/categories";
    results.push(
      await new Promise((resolve) => {
        const req = {
          method: "GET",
          url,
          originalUrl: url,
          baseUrl: "",
          path: url,
          headers: {},
          query: {},
          params: {},
          ip: "same-ip",
          app: {},
        } as unknown as Request;
        let status = 200;
        const headers: Record<string, string> = {};
        const res = {
          status(c: number) {
            status = c;
            return this;
          },
          setHeader(k: string, v: string) {
            headers[k] = String(v);
            return this;
          },
          json() {
            resolve({ status, headers });
            return this;
          },
        } as unknown as Response;
        (router as unknown as (a: Request, b: Response, c: NextFunction) => void)(
          req,
          res,
          (() => undefined) as NextFunction,
        );
      }),
    );
  }
  assert.equal(results[59].status, 200);
  assert.equal(results[60].status, 429);
  assert.ok(results[60].headers["Retry-After"]);
});
