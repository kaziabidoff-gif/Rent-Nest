import assert from "node:assert/strict";
import { test } from "node:test";
import { countUpcoming } from "./upcoming";

const now = new Date("2027-01-10T00:00:00Z");
const booking = (status: string, endAt: string) => ({ status, endAt });

test("counts only bookings that are still on and not over", () => {
  const bookings = [
    booking("CONFIRMED", "2027-01-11T00:00:00Z"),
    booking("AWAITING_PAYMENT", "2027-01-12T00:00:00Z"),
    booking("PENDING_PROVIDER", "2027-01-12T00:00:00Z"),
    booking("CONFIRMED", "2027-01-09T00:00:00Z"),
    booking("CANCELLED", "2027-01-12T00:00:00Z"),
  ];
  assert.equal(countUpcoming(bookings, now), 3);
});
