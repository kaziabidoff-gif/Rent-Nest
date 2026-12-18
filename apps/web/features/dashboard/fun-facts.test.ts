import test from "node:test";
import assert from "node:assert/strict";
import { dayOfYear, nearestArea, pickFact } from "./fun-facts";

const dhaka = { lat: 23.8103, lng: 90.4125 };

test("picks the nearest area within 8 km, otherwise nothing", () => {
  assert.equal(nearestArea(dhaka), "dhaka");
  assert.equal(nearestArea({ lat: 21.45, lng: 92.0 }), "coxsbazar");
  assert.equal(nearestArea({ lat: 24.2, lng: 89.0 }), null);
});

test("an area without a match gets a generic fact", () => {
  assert.equal(pickFact({ lat: 24.2, lng: 89.0 }, new Date("2026-12-13")).areaKeys.length, 0);
});

test("one fact per day: stable within a day, different on the next, and 'Another one' moves on", () => {
  const day = new Date("2026-12-13T08:00:00Z");
  assert.equal(pickFact(dhaka, day).id, pickFact(dhaka, new Date("2026-12-13T20:00:00Z")).id);
  assert.notEqual(pickFact(dhaka, day).id, pickFact(dhaka, new Date("2026-12-14T08:00:00Z")).id);
  assert.notEqual(pickFact(dhaka, day, 1).id, pickFact(dhaka, day).id);
  assert.equal(dayOfYear(new Date("2026-01-01T00:00:00Z")), 1);
});
