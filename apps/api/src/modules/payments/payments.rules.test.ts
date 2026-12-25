import assert from "node:assert/strict";
import test from "node:test";
import { guestRefundShare } from "./payments.cancellation-rule";
import { assertGatewayAddress } from "./payments.gateway";
import { ACCEPTED_HOLD_MINUTES, INSTANT_HOLD_MINUTES, paymentDeadline } from "./payments.holds";

const now = new Date("2026-12-25T06:00:00Z");
const hours = (count: number) => new Date(now.getTime() + count * 3_600_000);

test("a guest gets everything back more than 24 hours ahead, and 75% after that", () => {
  assert.equal(guestRefundShare(hours(25), now), 1);
  assert.equal(guestRefundShare(hours(24), now), 0.75);
  assert.equal(guestRefundShare(hours(1), now), 0.75);
});

test("a hold lasts its full time, or until the start if that is sooner", () => {
  assert.deepEqual(paymentDeadline(now, hours(100), ACCEPTED_HOLD_MINUTES), hours(24));
  assert.deepEqual(paymentDeadline(now, hours(3), ACCEPTED_HOLD_MINUTES), hours(3));
  assert.deepEqual(paymentDeadline(now, hours(3), INSTANT_HOLD_MINUTES), hours(1 / 6));
});

test("the live gateway is refused unless it is switched on by name", () => {
  const live = "https://securepay.sslcommerz.com";
  delete process.env.SSLCOMMERZ_ALLOW_LIVE;
  assert.throws(() => assertGatewayAddress(live));
  assert.doesNotThrow(() => assertGatewayAddress("https://sandbox.sslcommerz.com"));
  process.env.SSLCOMMERZ_ALLOW_LIVE = "true";
  assert.doesNotThrow(() => assertGatewayAddress(live));
  assert.throws(() => assertGatewayAddress("https://somewhere-else.example"));
  delete process.env.SSLCOMMERZ_ALLOW_LIVE;
});
