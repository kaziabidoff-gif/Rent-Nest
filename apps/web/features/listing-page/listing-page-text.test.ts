import assert from "node:assert/strict";
import { test } from "node:test";
import { advanceNote, homeRows, lengthText } from "./listing-page-text";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${Object.values(values).join(",")}` : key;

test("a length is given in hours only when it is a whole number of them", () => {
  assert.equal(lengthText(180, t, "en"), "page.hours:3");
  assert.equal(lengthText(60, t, "en"), "page.hour:1");
  assert.equal(lengthText(90, t, "en"), "page.minutes:90");
});

test("the advance is described in months only when it divides evenly", () => {
  assert.equal(advanceNote(36000, 18000, t, "en"), "page.advanceTwo");
  assert.equal(advanceNote(18000, 18000, t, "en"), "page.advanceMonth");
  assert.equal(advanceNote(20000, 18000, t, "en"), "page.advanceNote");
});

test("a home leaves out what the owner did not say", () => {
  const rows = homeRows(
    {
      bedrooms: 2,
      bathrooms: 2,
      floorAreaSqft: 950,
      floorNumber: null,
      furnished: null,
      availableFrom: "2020-01-01",
      minimumLeaseMonths: 12,
      securityDeposit: null,
    },
    t,
    "en",
  );
  assert.deepEqual(rows, [
    { label: "page.freeFrom", value: "page.now" },
    { label: "page.minStay", value: "page.months:12" },
  ]);
});
