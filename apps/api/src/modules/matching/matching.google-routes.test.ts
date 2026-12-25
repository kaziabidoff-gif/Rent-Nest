import test from "node:test";
import assert from "node:assert/strict";
import { RoutesApiError, rankByCommute } from "./matching.google-routes";

const origin = (latitude: number) => ({ latitude, longitude: 90.4 });

async function withFetch<T>(fake: typeof fetch, run: () => Promise<T>) {
  const original = globalThis.fetch;
  const key = process.env.GOOGLE_MAPS_API_KEY;
  globalThis.fetch = fake;
  process.env.GOOGLE_MAPS_API_KEY = "test-key";
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
    if (key === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = key;
  }
}

const reply = (duration: string, distanceMeters: number) =>
  new Response(JSON.stringify({ routes: [{ duration, distanceMeters }] }), { status: 200 });

test("listings are ranked by shortest travel time and the key never appears in the body", async () => {
  const bodies: string[] = [];
  const ranked = await withFetch(
    (async (_url: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body));
      const lat = JSON.parse(String(init?.body)).origin.location.latLng.latitude as number;
      return reply(lat === 23.1 ? "1800s" : "600s", 5000);
    }) as typeof fetch,
    () => rankByCommute([origin(23.1), origin(23.2)], "BUET, Dhaka", "DRIVE"),
  );
  assert.deepEqual(
    ranked.map((r) => r.route.durationSeconds),
    [600, 1800],
  );
  assert.ok(bodies.every((body) => !body.includes("test-key")));
});

test("a missing key is reported as not configured without calling Google", async () => {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.GOOGLE_MAPS_API_KEY;
  let called = false;
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    called = true;
    return reply("1s", 1);
  }) as typeof fetch;
  try {
    await assert.rejects(
      () => rankByCommute([origin(23.1)], "Dhaka", "WALK"),
      (error: unknown) =>
        error instanceof RoutesApiError &&
        error.code === "ROUTES_API_NOT_CONFIGURED" &&
        error.status === 503,
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = original;
    if (key !== undefined) process.env.GOOGLE_MAPS_API_KEY = key;
  }
});

test("when every route fails the error is surfaced; when only some fail the rest are still ranked", async () => {
  await assert.rejects(
    () =>
      withFetch((async () => new Response("{}", { status: 403 })) as typeof fetch, () =>
        rankByCommute([origin(23.1)], "Dhaka", "TRANSIT"),
      ),
    (error: unknown) => error instanceof RoutesApiError && error.code === "ROUTES_API_UNAVAILABLE",
  );
  const partial = await withFetch(
    (async (_url: unknown, init?: RequestInit) =>
      JSON.parse(String(init?.body)).origin.location.latLng.latitude === 23.1
        ? new Response("{}", { status: 500 })
        : reply("900s", 3000)) as typeof fetch,
    () => rankByCommute([origin(23.1), origin(23.2)], "Dhaka", "BICYCLE"),
  );
  assert.equal(partial.length, 1);
});
