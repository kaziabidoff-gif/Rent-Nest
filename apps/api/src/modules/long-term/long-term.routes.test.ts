import test from "node:test";
import assert from "node:assert/strict";
import { listing, provider, request, setup } from "../listings/listings.test-helpers";
import { createLongTermRouter } from "./long-term.routes";

test("provider GET /me returns exact coordinates only in the authenticated owner response", async () => {
  const { router } = await setup(createLongTermRouter);
  const result = await request(router, "GET", "/me");
  assert.equal(result.status, 200);
  const response = result.body as { data: Array<Record<string, unknown>> };
  // Decimal columns are serialized as JSON numbers by the shared serializer.
  assert.equal(response.data[0]?.latitude, 23.7925123);
  assert.equal(response.data[0]?.publicLatitude, 23.7931);
});

test("provider creation forces long-term DRAFT defaults and ignores client authority fields", async () => {
  const { router, getCreatedData } = await setup(createLongTermRouter);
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
  const { router } = await setup(createLongTermRouter, {
    listing: {
      findUnique: async () => ({ ...listing(), providerId: "another-provider", status: "DRAFT" }),
    },
  });
  const result = await request(router, "PATCH", "/listing-1", {});
  assert.equal(result.status, 403);
  assert.equal((result.body as { error: { code: string } }).error.code, "FORBIDDEN");
});

test("provider PATCH rejects a listing an admin is still reviewing", async () => {
  const { router } = await setup(createLongTermRouter, {
    listing: { findUnique: async () => ({ ...listing(), status: "PENDING_REVIEW" }) },
  });
  const result = await request(router, "PATCH", "/listing-1", {});
  assert.equal(result.status, 409);
  assert.equal((result.body as { error: { code: string } }).error.code, "LISTING_NOT_EDITABLE");
});

test("provider PATCH rejects archived listings as not editable", async () => {
  const { router } = await setup(createLongTermRouter, {
    listing: {
      findUnique: async () => ({ ...listing(), status: "ARCHIVED", archivedAt: new Date() }),
    },
  });
  const result = await request(router, "PATCH", "/listing-1", {});
  assert.equal(result.status, 409);
  assert.equal((result.body as { error: { code: string } }).error.code, "LISTING_NOT_EDITABLE");
});

test("provider PATCH updates the long-term subtype and removes any short-term subtype atomically", async () => {
  const { router, didRemoveShortTermDetails } = await setup(createLongTermRouter);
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
  const ready = setup(createLongTermRouter, {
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
  const { router, getUpdatedData } = await setup(createLongTermRouter);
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
  const { router } = await setup(createLongTermRouter, {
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
