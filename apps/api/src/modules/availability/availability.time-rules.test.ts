import assert from "node:assert/strict";
import test from "node:test";
import { isWithinAvailabilityRules, localDateDifference } from "./availability.time-rules";

const time = (value: string) => new Date(`1970-01-01T${value}:00.000Z`);

test("validates hourly spans against weekly Asia/Dhaka availability", () => {
  const rules = [{ dayOfWeek: 3, startTime: time("08:00"), endTime: time("12:00") }];
  assert.equal(
    isWithinAvailabilityRules(
      new Date("2026-12-16T03:00:00Z"),
      new Date("2026-12-16T04:00:00Z"),
      rules,
    ),
    true,
  );
  assert.equal(
    isWithinAvailabilityRules(
      new Date("2026-12-16T01:00:00Z"),
      new Date("2026-12-16T02:00:00Z"),
      rules,
    ),
    false,
  );
});

test("uses Bangladesh local calendar dates when counting days or nights", () => {
  assert.equal(
    localDateDifference(new Date("2026-12-16T18:30:00Z"), new Date("2026-12-17T18:30:00Z")),
    1,
  );
  assert.equal(
    localDateDifference(new Date("2026-12-16T18:30:00Z"), new Date("2026-12-19T18:30:00Z")),
    3,
  );
});
