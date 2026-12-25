import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateDurationUnits,
  canTransitionBooking,
  isOverlapping,
  BookingRuleError,
} from "./bookings.rules";

test("computes duration by the listing's configured unit", () => {
  assert.equal(
    calculateDurationUnits(
      new Date("2026-12-16T03:00:00Z"),
      new Date("2026-12-16T05:00:00Z"),
      "HOUR",
    ),
    2,
  );
  assert.equal(
    calculateDurationUnits(
      new Date("2026-12-16T18:30:00Z"),
      new Date("2026-12-18T18:30:00Z"),
      "NIGHT",
    ),
    2,
  );
});

test("rejects invalid date order and sub-day calendar bookings", () => {
  assert.throws(
    () =>
      calculateDurationUnits(
        new Date("2026-12-17T00:00:00Z"),
        new Date("2026-12-16T00:00:00Z"),
        "DAY",
      ),
    BookingRuleError,
  );
  assert.throws(
    () =>
      calculateDurationUnits(
        new Date("2026-12-16T03:00:00Z"),
        new Date("2026-12-16T04:00:00Z"),
        "NIGHT",
      ),
    BookingRuleError,
  );
});

test("uses half-open overlap semantics so adjacent bookings do not conflict", () => {
  const start = new Date("2026-12-16T03:00:00Z");
  assert.equal(
    isOverlapping(
      start,
      new Date("2026-12-16T04:00:00Z"),
      new Date("2026-12-16T04:00:00Z"),
      new Date("2026-12-16T05:00:00Z"),
    ),
    false,
  );
  assert.equal(
    isOverlapping(
      start,
      new Date("2026-12-16T05:00:00Z"),
      new Date("2026-12-16T04:00:00Z"),
      new Date("2026-12-16T06:00:00Z"),
    ),
    true,
  );
});

test("allows only defined backend booking transitions", () => {
  // Accepting a request never confirms it: the guest pays first.
  assert.equal(canTransitionBooking("PENDING_PROVIDER", "AWAITING_PAYMENT"), true);
  assert.equal(canTransitionBooking("PENDING_PROVIDER", "CONFIRMED"), false);
  assert.equal(canTransitionBooking("AWAITING_PAYMENT", "CONFIRMED"), true);
  assert.equal(canTransitionBooking("PENDING_PROVIDER", "REJECTED"), true);
  assert.equal(canTransitionBooking("CONFIRMED", "COMPLETED"), true);
  assert.equal(canTransitionBooking("REJECTED", "CONFIRMED"), false);
  assert.equal(canTransitionBooking("CANCELLED", "COMPLETED"), false);
});
