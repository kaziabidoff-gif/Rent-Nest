import assert from "node:assert/strict";
import test from "node:test";
import { summarizeHostBookings } from "./booking-stats";

const now = new Date("2026-12-20T10:00:00Z"); // 16:00 in Dhaka
const row = (status: string, startAt: string, totalPrice = "1000") => ({
  status,
  startAt,
  totalPrice,
  currency: "BDT",
});

test("counts pending requests and today's confirmed check-ins by Dhaka day", () => {
  const stats = summarizeHostBookings(
    [
      row("PENDING_PROVIDER", "2026-12-25T04:00:00Z"),
      row("CONFIRMED", "2026-12-20T03:00:00Z"),
      row("CONFIRMED", "2026-12-20T20:00:00Z"), // 02:00 on the 21st in Dhaka, not today
      row("CANCELLED", "2026-12-20T03:00:00Z"),
    ],
    now,
  );
  assert.equal(stats.pending, 1);
  assert.equal(stats.today, 1);
});

test("earnings add approved and completed bookings in this month only", () => {
  const stats = summarizeHostBookings(
    [
      row("CONFIRMED", "2026-12-28T04:00:00Z", "500"),
      row("COMPLETED", "2026-12-02T04:00:00Z", "250.50"),
      row("PENDING_PROVIDER", "2026-12-28T04:00:00Z", "900"),
      row("CONFIRMED", "2027-01-05T04:00:00Z", "700"),
    ],
    now,
  );
  assert.equal(stats.earningsThisMonth, 750.5);
});
