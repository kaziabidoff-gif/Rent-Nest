import test from "node:test";
import assert from "node:assert/strict";
import { deriveHostStatus } from "./host.status";

test("hostStatus derivation", () => {
  const now = new Date();
  assert.equal(deriveHostStatus(null), "NONE");
  assert.equal(deriveHostStatus({ verificationStatus: "PENDING", submittedAt: null }), "NONE");
  assert.equal(deriveHostStatus({ verificationStatus: "REJECTED", submittedAt: null }), "NONE");
  assert.equal(deriveHostStatus({ verificationStatus: "PENDING", submittedAt: now }), "PENDING");
  assert.equal(deriveHostStatus({ verificationStatus: "REJECTED", submittedAt: now }), "REJECTED");
  assert.equal(deriveHostStatus({ verificationStatus: "VERIFIED", submittedAt: null }), "VERIFIED");
});
