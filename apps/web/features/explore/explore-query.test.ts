import test from "node:test";
import assert from "node:assert/strict";
import { exploreHref, readDistance, readMinutes } from "./explore-query";

test("changing a filter keeps the others and goes back to the first page", () => {
  assert.equal(exploreHref("q=lake&page=3", { maxPrice: 5000 }), "/listings?q=lake&maxPrice=5000");
});

test("an empty value removes the filter", () => {
  assert.equal(exploreHref("q=lake&maxPrice=5000", { q: "", maxPrice: null }), "/listings");
});

test("minutes default to half an hour and distance to any", () => {
  assert.equal(readMinutes({}), 30);
  assert.equal(readMinutes({ minutes: "15" }), 15);
  assert.equal(readDistance({ within: "nonsense" }), null);
});
