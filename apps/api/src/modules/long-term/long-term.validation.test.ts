import test from "node:test";
import assert from "node:assert/strict";
import { validateLongTermListingInput } from "./long-term.validation";

const validInput = {
  title: "  Sunny apartment ",
  description: "A comfortable place",
  propertyType: "APARTMENT",
  address: "12 Lake Road",
  city: "Dhaka",
  area: "Gulshan",
  latitude: "23.79251234",
  longitude: "90.40781234",
  price: "35000",
  bedrooms: "2",
  bathrooms: 1,
  floorAreaSqft: "950.50",
  furnished: false,
  availableFrom: "2026-12-15",
  floorNumber: "0",
  minimumLeaseMonths: "6",
  securityDeposit: "0",
};

test("validates and normalizes long-term listing fields", () => {
  const result = validateLongTermListingInput(validInput);
  assert.equal(result.errors.length, 0);
  assert.equal(result.data?.title, "Sunny apartment");
  assert.equal(result.data?.latitude, 23.7925123);
  assert.equal(result.data?.price, "35000.00");
  assert.equal(result.data?.floorNumber, 0);
});

test("rejects impossible calendar dates", () => {
  const result = validateLongTermListingInput({ ...validInput, availableFrom: "2026-02-31" });
  assert.ok(result.errors.some(({ field }) => field === "availableFrom"));
});

test("rejects invalid coordinates, decimal precision, and non-boolean furnished values", () => {
  const result = validateLongTermListingInput({
    ...validInput,
    latitude: 91,
    price: "10.999",
    furnished: "false",
  });
  assert.ok(result.errors.some(({ field }) => field === "latitude"));
  assert.ok(result.errors.some(({ field }) => field === "price"));
  assert.ok(result.errors.some(({ field }) => field === "furnished"));
});

test("rejects whole numbers outside PostgreSQL integer bounds", () => {
  const result = validateLongTermListingInput({ ...validInput, floorNumber: "2147483648" });
  assert.ok(result.errors.some(({ field }) => field === "floorNumber"));
});
