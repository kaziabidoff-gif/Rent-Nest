import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { validateLongTermListingInput } from "./validation";
import type { FieldError, ValidatedLongTermListing } from "./validation";

// ---------- helpers ----------

function validPayload(overrides: Record<string, unknown> = {}) {
       return {
              title: "Sunny 2-bedroom flat",
              description: "Close to the main road, with a lift.",
              propertyType: "APARTMENT",
              address: "House 5, Road 3, Dhanmondi",
              city: "Dhaka",
              area: "Dhanmondi",
              latitude: 23.7461,
              longitude: 90.376,
              price: "25000",
              bedrooms: 2,
              bathrooms: 2,
              floorAreaSqft: 950.5,
              furnished: false,
              availableFrom: "2027-01-15",
              ...overrides,
       };
}

function expectOk(body: unknown): ValidatedLongTermListing {
       const result = validateLongTermListingInput(body);
       if (!result.ok) {
              throw new assert.AssertionError({ message: `Expected valid input but got errors: ${JSON.stringify(result.errors)}` });
       }
       return result.data;
}

function expectErrors(body: unknown): FieldError[] {
       const result = validateLongTermListingInput(body);
       if (result.ok) {
              throw new assert.AssertionError({ message: "Expected validation errors but the input was accepted." });
       }
       return result.errors;
}

function fieldsOf(errors: FieldError[]) {
       return errors.map((error) => error.field);
}

// ---------- validation tests (no server, no database) ----------

describe("validateLongTermListingInput", () => {
       it("accepts a valid payload and normalises values", () => {
              const data = expectOk(validPayload({ title: "  Sunny 2-bedroom flat  " }));
              assert.equal(data.title, "Sunny 2-bedroom flat");
              assert.equal(data.latitude, "23.7461000");
              assert.equal(data.longitude, "90.3760000");
              assert.equal(data.price, "25000");
              assert.equal(data.floorAreaSqft, "950.5");
              assert.equal(data.availableFrom, "2027-01-15");
              assert.equal(data.furnished, false);
       });

       it("ignores client-supplied status, providerId, currency and listingType", () => {
              const data = expectOk(
                     validPayload({ status: "PUBLISHED", providerId: "someone-else", currency: "USD", listingType: "SHORT_TERM", publishedAt: "2020-01-01" }),
              );
              for (const forbidden of ["status", "providerId", "currency", "listingType", "publishedAt"]) {
                     assert.equal(forbidden in data, false, `${forbidden} must not appear in the validated data`);
              }
       });

       it("rejects each missing required field", () => {
              const required = [
                     "title", "description", "propertyType", "address", "city", "area", "latitude", "longitude",
                     "price", "bedrooms", "bathrooms", "floorAreaSqft", "furnished", "availableFrom",
              ];
              for (const field of required) {
                     const payload: Record<string, unknown> = validPayload();
                     delete payload[field];
                     assert.ok(fieldsOf(expectErrors(payload)).includes(field), `${field} should be reported as missing`);
              }
       });

       it("rejects a body that is not a JSON object", () => {
              for (const body of [undefined, null, [], "text", 42]) {
                     assert.deepEqual(fieldsOf(expectErrors(body)), ["body"]);
              }
       });

       it("rejects invalid dates", () => {
              for (const availableFrom of ["2026-02-31", "2027-13-01", "15-01-2027", "2027/01/15", "tomorrow", 20270115]) {
                     assert.ok(fieldsOf(expectErrors(validPayload({ availableFrom }))).includes("availableFrom"), `${String(availableFrom)} should be rejected`);
              }
       });

       it("rejects zero, negative and malformed prices", () => {
              for (const price of [0, "0", "0.00", -100, "-5", "abc", "100.123", "12345678901"]) {
                     assert.ok(fieldsOf(expectErrors(validPayload({ price }))).includes("price"), `${String(price)} should be rejected`);
              }
       });

       it("accepts a price with up to 2 decimal places", () => {
              assert.equal(expectOk(validPayload({ price: "18500.50" })).price, "18500.50");
       });

       it("rejects out-of-range coordinates", () => {
              assert.ok(fieldsOf(expectErrors(validPayload({ latitude: 91 }))).includes("latitude"));
              assert.ok(fieldsOf(expectErrors(validPayload({ longitude: -181 }))).includes("longitude"));
       });

       it("requires furnished to be a real boolean", () => {
              assert.ok(fieldsOf(expectErrors(validPayload({ furnished: "yes" }))).includes("furnished"));
              assert.equal(expectOk(validPayload({ furnished: true })).furnished, true);
       });

       describe("optional fields", () => {
              it("are null when not sent", () => {
                     const data = expectOk(validPayload());
                     assert.equal(data.floorNumber, null);
                     assert.equal(data.minimumLeaseMonths, null);
                     assert.equal(data.securityDeposit, null);
              });

              it("are accepted when valid", () => {
                     const data = expectOk(validPayload({ floorNumber: 4, minimumLeaseMonths: 12, securityDeposit: "50000" }));
                     assert.equal(data.floorNumber, 4);
                     assert.equal(data.minimumLeaseMonths, 12);
                     assert.equal(data.securityDeposit, "50000");
              });

              it("accept a zero security deposit and a ground-floor / basement floor number", () => {
                     const data = expectOk(validPayload({ floorNumber: -1, securityDeposit: "0" }));
                     assert.equal(data.floorNumber, -1);
                     assert.equal(data.securityDeposit, "0");
              });

              it("are rejected when sent but invalid", () => {
                     assert.ok(fieldsOf(expectErrors(validPayload({ floorNumber: 1.5 }))).includes("floorNumber"));
                     assert.ok(fieldsOf(expectErrors(validPayload({ minimumLeaseMonths: 0 }))).includes("minimumLeaseMonths"));
                     assert.ok(fieldsOf(expectErrors(validPayload({ securityDeposit: "-1" }))).includes("securityDeposit"));
              });
       });
});

// ---------- HTTP route tests (real Express app, no database, no real Clerk session) ----------
// Every request below is rejected BEFORE any database call, so no database is needed.
// Dummy environment values are set only so the app modules can be loaded.

describe("listing routes (no login, no database)", () => {
       let server: Server;
       let baseUrl = "";

       before(async () => {
              process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/test";
              process.env.CLERK_SECRET_KEY = "sk_live_dummy_for_tests";
              process.env.CLERK_PUBLISHABLE_KEY = "pk_live_Y2xlcmsuZXhhbXBsZS5jb20k";

              const { default: app } = await import("../app");
              server = app.listen(0, "127.0.0.1");
              await new Promise<void>((resolve) => server.once("listening", () => resolve()));

              const address = server.address();
              if (!address || typeof address === "string") throw new Error("Could not read the test server address.");
              baseUrl = `http://127.0.0.1:${address.port}`;
       });

       after(async () => {
              server.closeAllConnections();
              await new Promise<void>((resolve) => server.close(() => resolve()));
       });

       async function request(method: string, path: string, body?: unknown) {
              const response = await fetch(`${baseUrl}${path}`, {
                     method,
                     headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
                     body: body !== undefined ? JSON.stringify(body) : undefined,
              });
              return { status: response.status, json: (await response.json()) as { success: boolean; error?: { code: string; details?: FieldError[] } } };
       }

       it("POST /api/v1/listings without login returns 401 UNAUTHENTICATED", async () => {
              const { status, json } = await request("POST", "/api/v1/listings", validPayload());
              assert.equal(status, 401);
              assert.equal(json.success, false);
              assert.equal(json.error?.code, "UNAUTHENTICATED");
       });

       it("PATCH /api/v1/listings/:id without login returns 401 UNAUTHENTICATED", async () => {
              const { status, json } = await request("PATCH", "/api/v1/listings/3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c", validPayload());
              assert.equal(status, 401);
              assert.equal(json.error?.code, "UNAUTHENTICATED");
       });

       it("GET /api/v1/listings/me without login returns 401 (so /me is not swallowed by /:id)", async () => {
              const { status, json } = await request("GET", "/api/v1/listings/me");
              assert.equal(status, 401);
              assert.equal(json.error?.code, "UNAUTHENTICATED");
       });

       it("GET /api/v1/listings?minPrice=abc returns 400 VALIDATION_ERROR", async () => {
              const { status, json } = await request("GET", "/api/v1/listings?minPrice=abc");
              assert.equal(status, 400);
              assert.equal(json.success, false);
              assert.equal(json.error?.code, "VALIDATION_ERROR");
              assert.ok(json.error?.details?.some((detail) => detail.field === "minPrice"));
       });

       it("GET /api/v1/listings rejects malformed bedrooms and propertyType", async () => {
              const bedrooms = await request("GET", "/api/v1/listings?bedrooms=2.5");
              assert.equal(bedrooms.status, 400);
              assert.equal(bedrooms.json.error?.code, "VALIDATION_ERROR");

              const propertyType = await request("GET", "/api/v1/listings?propertyType=CASTLE");
              assert.equal(propertyType.status, 400);
              assert.equal(propertyType.json.error?.code, "VALIDATION_ERROR");
       });
});