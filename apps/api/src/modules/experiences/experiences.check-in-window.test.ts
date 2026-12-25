import assert from "node:assert/strict";
import { test } from "node:test";
import { isDoorOpen } from "./experiences.check-in-window";

const startAt = new Date("2026-12-26T11:00:00Z");
const endAt = new Date("2026-12-26T13:00:00Z");
const at = (time: string) => new Date(`2026-12-26T${time}:00Z`);

test("an experience opens one hour before the start and closes at the end", () => {
  const booking = { sessionId: "s", startAt, endAt };
  assert.equal(isDoorOpen(booking, at("09:59")), false);
  assert.equal(isDoorOpen(booking, at("10:00")), true);
  assert.equal(isDoorOpen(booking, at("13:00")), true);
  assert.equal(isDoorOpen(booking, at("13:01")), false);
});

test("a stay or venue opens at its start time", () => {
  const booking = { sessionId: null, startAt, endAt };
  assert.equal(isDoorOpen(booking, at("10:59")), false);
  assert.equal(isDoorOpen(booking, at("11:00")), true);
});
