import assert from "node:assert/strict";
import test from "node:test";
import express, { type RequestHandler } from "express";
import type { AddressInfo } from "node:net";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";
const ID = "b1000000-0000-4000-8000-000000000001";

async function start(overrides: Record<string, unknown> = {}, signedIn = true) {
  const { createProviderAvailabilityRouter, createPublicAvailabilityRouter } =
    await import("./availability.routes");
  const { AvailabilityError } = await import("./availability.errors");
  const calls: Array<[string, unknown[]]> = [];
  const service = new Proxy({} as never, {
    get:
      (_t, name: string) =>
      async (...args: unknown[]) => {
        calls.push([name, args]);
        if (name in overrides) return (overrides[name] as (...a: unknown[]) => unknown)(...args);
        return { ok: true };
      },
  });
  const authenticate: RequestHandler = (_req, res, next) => {
    if (!signedIn)
      return void res.status(401).json({ success: false, error: { code: "UNAUTHENTICATED" } });
    res.locals.bookingUser = { id: "u1", roles: ["PROVIDER"], providerProfile: null };
    next();
  };
  const app = express();
  app.use(express.json());
  app.use("/api/v1/listings", createPublicAvailabilityRouter(service));
  app.use("/api/v1/provider", createProviderAvailabilityRouter(service, authenticate));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base,
    calls,
    AvailabilityError,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test("public calendar validates the listing id, passes month and span and is never cached", async () => {
  const ctx = await start();
  try {
    assert.equal((await fetch(`${ctx.base}/api/v1/listings/not-a-uuid/calendar`)).status, 400);
    const response = await fetch(`${ctx.base}/api/v1/listings/${ID}/calendar?month=2026-12&span=2`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(ctx.calls.at(-1)?.[1], [ID, "2026-12", 2]);
    await fetch(`${ctx.base}/api/v1/listings/${ID}/slots?date=2026-12-21`);
    assert.deepEqual(ctx.calls.at(-1), ["getSlots", [ID, "2026-12-21"]]);
  } finally {
    await ctx.close();
  }
});

test("service errors keep their status and code", async () => {
  const ctx = await start();
  const { AvailabilityError } = ctx;
  const failing = await start({
    getSlots: () => {
      throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
    },
  });
  try {
    const response = await fetch(`${failing.base}/api/v1/listings/${ID}/slots?date=2026-12-21`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, "LISTING_NOT_FOUND");
  } finally {
    await failing.close();
    await ctx.close();
  }
});

test("provider routes need a session and validate bodies before touching the service", async () => {
  const anonymous = await start({}, false);
  const ctx = await start();
  try {
    assert.equal(
      (await fetch(`${anonymous.base}/api/v1/provider/listings/${ID}/availability`)).status,
      401,
    );
    const bad = await fetch(`${ctx.base}/api/v1/provider/listings/${ID}/availability/weekly`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        days: [{ dayOfWeek: 1, windows: [{ start: "18:00", end: "09:00" }] }],
      }),
    });
    assert.equal(bad.status, 400);
    assert.equal(
      ctx.calls.some(([name]) => name === "setWeeklyHours"),
      false,
    );
    const good = await fetch(`${ctx.base}/api/v1/provider/listings/${ID}/availability/weekly`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        days: [{ dayOfWeek: 1, windows: [{ start: "09:00", end: "17:00" }] }],
      }),
    });
    assert.equal(good.status, 200);
    const block = await fetch(`${ctx.base}/api/v1/provider/listings/${ID}/availability/blocked`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ startAt: "2030-01-01T00:00:00Z", endAt: "2030-01-02T00:00:00Z" }),
    });
    assert.equal(block.status, 201);
    assert.equal(
      (
        await fetch(`${ctx.base}/api/v1/provider/listings/${ID}/availability/blocked/nope`, {
          method: "DELETE",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${ctx.base}/api/v1/provider/listings/${ID}/availability/blocked/${ID}`, {
          method: "DELETE",
        })
      ).status,
      204,
    );
    assert.equal(
      (await fetch(`${ctx.base}/api/v1/provider/availability/agenda?listingId=bad`)).status,
      400,
    );
  } finally {
    await anonymous.close();
    await ctx.close();
  }
});
