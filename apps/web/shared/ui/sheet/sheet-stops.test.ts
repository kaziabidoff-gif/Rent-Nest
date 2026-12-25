import test from "node:test";
import assert from "node:assert/strict";
import { nearestStop, stepStop, stopOffsets } from "./sheet-stops";

test("the panel rests at the top, part way, or just showing its head", () => {
  assert.deepEqual(stopOffsets(768, 170), { full: 84, half: 372, peek: 598 });
});

test("a very short area never puts a stop above the full one", () => {
  assert.deepEqual(stopOffsets(200, 170), { full: 84, half: 84, peek: 84 });
});

test("letting go snaps to the closest stop", () => {
  const offsets = stopOffsets(768, 170);
  assert.equal(nearestStop(90, offsets), "full");
  assert.equal(nearestStop(400, offsets), "half");
  assert.equal(nearestStop(700, offsets), "peek");
});

test("arrow keys move one stop and stop at the ends", () => {
  assert.equal(stepStop("half", -1), "full");
  assert.equal(stepStop("half", 1), "peek");
  assert.equal(stepStop("full", -1), "full");
  assert.equal(stepStop("peek", 1), "peek");
});
