import assert from "node:assert/strict";
import test from "node:test";
import { isWithinAvailabilityRules } from "./time-rules";

function time(utcTime: string) { return new Date(`1970-01-01T${utcTime}:00.000Z`); }

test("accepts a period contained by the listing's Asia/Dhaka weekly rule", () => {
  const rules = [{ dayOfWeek: 3, startTime: time("08:00"), endTime: time("12:00") }];
  assert.equal(isWithinAvailabilityRules(new Date("2026-12-16T03:00:00Z"), new Date("2026-12-16T04:00:00Z"), rules), true);
});

test("rejects a period outside the listing's weekly rule", () => {
  const rules = [{ dayOfWeek: 3, startTime: time("10:00"), endTime: time("12:00") }];
  assert.equal(isWithinAvailabilityRules(new Date("2026-12-16T03:00:00Z"), new Date("2026-12-16T04:00:00Z"), rules), false);
});

test("rejects an overnight period when its first local weekday has no rule", () => {
  const onlyThursday = [{ dayOfWeek: 4, startTime: time("18:00"), endTime: time("19:00") }];
  assert.equal(isWithinAvailabilityRules(new Date("2026-12-16T17:30:00Z"), new Date("2026-12-16T18:30:00Z"), onlyThursday), false);
});
