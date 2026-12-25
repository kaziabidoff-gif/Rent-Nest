import test from "node:test";
import assert from "node:assert/strict";
import { AdminError } from "./admin-operations.errors";
import {
  validateAmenityName,
  validateListingDecision,
  validateReportDecision,
} from "./admin-operations.rules";

test("amenity names are trimmed and length-limited", () => {
  assert.equal(validateAmenityName("  Balcony  "), "Balcony");
  for (const invalid of [null, "x", " ", "x".repeat(101)])
    assert.throws(
      () => validateAmenityName(invalid),
      (error) => error instanceof AdminError && error.status === 400,
    );
});

test("admin report and listing decisions only accept explicit supported values", () => {
  assert.equal(validateReportDecision("RESOLVED"), "RESOLVED");
  assert.equal(validateReportDecision("DISMISSED"), "DISMISSED");
  assert.equal(validateListingDecision("APPROVE"), "APPROVE");
  assert.equal(validateListingDecision("REJECT"), "REJECT");
  for (const invalid of ["PUBLISHED", "DELETE", null, undefined]) {
    assert.throws(() => validateReportDecision(invalid), AdminError);
    assert.throws(() => validateListingDecision(invalid), AdminError);
  }
});
