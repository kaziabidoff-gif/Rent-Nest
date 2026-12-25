import test from "node:test";
import assert from "node:assert/strict";
import { shortPrice } from "./listing-format";

test("short price for map pins", () => {
  assert.equal(
    shortPrice({ price: 12000, listingType: "LONG_TERM", shortTermDetails: null }),
    "৳12k",
  );
  assert.equal(
    shortPrice({ price: 12500, listingType: "LONG_TERM", shortTermDetails: null }),
    "৳12.5k",
  );
  assert.equal(
    shortPrice({
      price: 850,
      listingType: "SHORT_TERM",
      shortTermDetails: { pricingUnit: "HOUR" } as never,
    }),
    "৳850/hr",
  );
  assert.equal(
    shortPrice({
      price: 3000,
      listingType: "SHORT_TERM",
      shortTermDetails: { pricingUnit: "DAY" } as never,
    }),
    "৳3k/day",
  );
});
