import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "@prisma/client";
import { earningOf, type EarningBooking } from "./earnings.rules";

const now = new Date("2026-12-22T12:00:00Z");
const money = (value: string) => new Prisma.Decimal(value);
const booking = (change: Partial<EarningBooking> = {}): EarningBooking => ({
  status: "CONFIRMED",
  endAt: new Date("2026-12-25T12:00:00Z"),
  checkedInAt: null,
  payoutId: null,
  commissionRate: money("12"),
  payments: [{ status: "SUCCESS", amount: money("1700"), refunds: [] }],
  ...change,
});

test("the platform keeps 12% and the host the rest", () => {
  const { commission, hostShare, state } = earningOf(booking(), now);
  assert.deepEqual(
    [commission.toString(), hostShare.toString(), state],
    ["204", "1496", "UPCOMING"],
  );
});

test("uneven amounts are rounded once, so both shares still add up", () => {
  const { commission, hostShare } = earningOf(
    booking({ payments: [{ status: "SUCCESS", amount: money("333.33"), refunds: [] }] }),
    now,
  );
  assert.equal(commission.add(hostShare).toString(), "333.33");
});

test("money waits for the check-in and the end, then is ready, then paid out", () => {
  const past = new Date("2026-12-22T10:00:00Z");
  assert.equal(earningOf(booking({ endAt: past }), now).state, "NOT_CHECKED_IN");
  assert.equal(earningOf(booking({ endAt: past, checkedInAt: past }), now).state, "CHECKED_IN");
  assert.equal(earningOf(booking({ endAt: past, status: "COMPLETED" }), now).state, "READY");
  assert.equal(
    earningOf(booking({ endAt: past, status: "COMPLETED", payoutId: "x" }), now).state,
    "PAID_OUT",
  );
});

test("a full refund leaves nothing; a late cancellation splits what was kept", () => {
  const cancelled = (refund: string) =>
    earningOf(
      booking({
        status: "CANCELLED",
        payments: [
          {
            status: "REFUND_PENDING",
            amount: money("1000"),
            refunds: [{ amount: money(refund), status: "PENDING" }],
          },
        ],
      }),
      now,
    );
  assert.deepEqual(
    [cancelled("1000").hostShare.toString(), cancelled("1000").state],
    ["0", "REFUNDED"],
  );
  assert.deepEqual(
    [
      cancelled("800").hostShare.toString(),
      cancelled("800").commission.toString(),
      cancelled("800").state,
    ],
    ["176", "24", "READY"],
  );
});
