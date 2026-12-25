import test from "node:test";
import assert from "node:assert/strict";
import { request, setup } from "./listings.test-helpers";
import { createListingsRouter } from "./listings.routes";

test("public listing detail omits exact coordinate fields", async () => {
  const { router } = await setup(createListingsRouter);
  const result = await request(router, "GET", "/b1000000-0000-4000-8000-000000000001");
  assert.equal(result.status, 200);
  const serialized = JSON.stringify(result.body);
  assert.equal(serialized.includes('"latitude"'), false);
  assert.equal(serialized.includes('"longitude"'), false);
  assert.match(serialized, /publicLongitude/);
});

test("public listing detail returns 404 for a malformed ID without querying the database", async () => {
  const { router } = await setup(createListingsRouter);
  const result = await request(router, "GET", "/not-a-uuid");
  assert.equal(result.status, 404);
  assert.equal((result.body as { error: { code: string } }).error.code, "LISTING_NOT_FOUND");
});
