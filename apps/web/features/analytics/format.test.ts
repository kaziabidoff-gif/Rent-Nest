import test from "node:test";
import assert from "node:assert/strict";
import {
  analyticsQuery,
  bucketLabel,
  countAxisMax,
  customRangeError,
  formatBdt,
  formatBdtShort,
  formatPercent,
  formatRating,
  labelIndexes,
  niceMax,
  rangeLabel,
} from "./format";

test("query string sends from/to only for a custom range", () => {
  assert.equal(
    analyticsQuery({ period: "30d", from: "2026-01-01", to: "2026-01-31" }),
    "?period=30d",
  );
  assert.equal(
    analyticsQuery({
      period: "custom",
      from: "2026-01-01",
      to: "2026-01-31",
      listingType: "SHORT_TERM",
    }),
    "?period=custom&from=2026-01-01&to=2026-01-31&listingType=SHORT_TERM",
  );
  assert.equal(
    analyticsQuery({ period: "7d", providerId: "p-1" }, { page: 2, limit: 10 }),
    "?period=7d&providerId=p-1&page=2&limit=10",
  );
});

test("custom range check matches the API rules", () => {
  assert.equal(customRangeError("2026-01-01", "2026-01-31"), null);
  assert.match(customRangeError("2026-01-01", "")!, /both/);
  assert.match(customRangeError("2026-02-01", "2026-01-01")!, /on or after/);
  assert.equal(customRangeError("2026-01-01", "2027-01-01"), null, "366 days is allowed");
  assert.match(customRangeError("2026-01-01", "2027-01-02")!, /366/);
});

test("money, percent and rating formatting", () => {
  assert.equal(formatBdt("3500.3"), "৳3,500.30");
  assert.equal(formatBdt("0.00"), "৳0.00");
  assert.equal(formatBdt("not a number"), "৳0.00");
  assert.equal(formatBdtShort(950), "৳950");
  assert.equal(formatBdtShort(3500), "৳3.5k");
  assert.equal(formatBdtShort(1_250_000), "৳1.3M");
  assert.equal(formatPercent(0.6667), "66.7%");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(null), "—");
  assert.equal(formatRating(4.333), "4.33 / 5");
  assert.equal(formatRating(null), "—");
});

test("bucket and range labels use the calendar date as given", () => {
  assert.equal(bucketLabel("2026-12-14", "2026-12-14", "day"), "14 Dec");
  assert.equal(bucketLabel("2026-11-01", "2026-11-07", "week"), "1–7 Nov");
  assert.equal(bucketLabel("2026-11-29", "2026-12-05", "week"), "29 Nov–5 Dec");
  assert.equal(bucketLabel("2026-01-15", "2026-01-31", "month"), "Jan 2026");
  assert.equal(rangeLabel("2026-12-14", "2026-12-20"), "14 Dec 2026 – 20 Dec 2026");
});

test("chart scale rounds up to readable numbers", () => {
  assert.equal(niceMax([]), 1);
  assert.equal(niceMax([0, 0]), 1);
  assert.equal(niceMax([3]), 5);
  assert.equal(niceMax([7]), 10);
  assert.equal(niceMax([18]), 20);
  assert.equal(niceMax([3500.3]), 5000);
  assert.equal(niceMax([100]), 100);
});

test("x-axis labels include the ends and never exceed the limit", () => {
  assert.deepEqual(labelIndexes(5), [0, 1, 2, 3, 4]);
  const many = labelIndexes(30);
  assert.equal(many.length, 7);
  assert.equal(many[0], 0);
  assert.equal(many.at(-1), 29);
});

test("count axes keep whole-number gridlines", () => {
  assert.equal(countAxisMax([0]), 2);
  assert.equal(countAxisMax([1]), 2);
  assert.equal(countAxisMax([3]), 6);
  assert.equal(countAxisMax([7]), 10);
  assert.equal(countAxisMax([18]), 20);
});
