import assert from "node:assert/strict";
import { test } from "node:test";
import { longTermFacts } from "./long-term-facts";

const blank = {
  bedrooms: null,
  bathrooms: null,
  floorAreaSqft: null,
  floorNumber: null,
  furnished: null,
  availableFrom: null,
  minimumLeaseMonths: null,
  securityDeposit: null,
};

test("a home with nothing filled in shows no facts", () => {
  assert.deepEqual(longTermFacts(blank), []);
});

test("zero and no are answers, not blanks", () => {
  const facts = longTermFacts({ ...blank, floorNumber: 0, furnished: false, bedrooms: 0 });
  assert.deepEqual(facts, [
    { label: "Bedrooms", value: "0" },
    { label: "Floor", value: "Ground" },
    { label: "Furnished", value: "No" },
  ]);
});
