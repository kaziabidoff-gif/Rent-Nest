import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

async function serve(
  analyze: (userId: string, body: unknown) => Promise<unknown>,
  authed = true,
  perMinute = 5,
) {
  const { createAgreementsRouter } = await import("./agreements.routes");
  const authenticate: express.RequestHandler = (_req, res, next) => {
    if (!authed)
      return void res
        .status(401)
        .json({ success: false, error: { code: "UNAUTHENTICATED", message: "x" } });
    res.locals.bookingUser = { id: "user-1" };
    return next();
  };
  const app = express();
  app.use(
    "/api/v1/agreements",
    createAgreementsRouter({ service: { analyze }, authenticate, perMinute }),
  );
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/agreements/analyze`;
  return { base, close: () => server.close() };
}

test("requires a session and passes the user id and large bodies through", async () => {
  const denied = await serve(async () => ({}), false);
  assert.equal((await fetch(denied.base, { method: "POST" })).status, 401);
  denied.close();

  let seen: { userId: string; size: number } | undefined;
  const ok = await serve(async (userId, body) => {
    seen = { userId, size: JSON.stringify(body).length };
    return { done: true };
  });
  const big = JSON.stringify({ blob: "a".repeat(5 * 1024 * 1024) });
  const response = await fetch(ok.base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: big,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(seen?.userId, "user-1");
  assert.ok((seen?.size ?? 0) > 5_000_000);
  ok.close();
});

test("maps service errors and rate limits", async () => {
  const { AgreementError } = await import("./agreements.errors");
  const failing = await serve(
    async () => {
      throw new AgreementError(429, "AI_DAILY_LIMIT", "limit");
    },
    true,
    2,
  );
  const post = () =>
    fetch(failing.base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  const first = await post();
  assert.equal(first.status, 429);
  assert.equal(((await first.json()) as { error: { code: string } }).error.code, "AI_DAILY_LIMIT");
  await post();
  const limited = await post();
  assert.equal(((await limited.json()) as { error: { code: string } }).error.code, "RATE_LIMITED");
  failing.close();
});
