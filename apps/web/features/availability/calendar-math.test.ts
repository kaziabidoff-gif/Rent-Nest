import assert from "node:assert/strict";
import test from "node:test";
import {
  addMonths,
  allowedSlotCounts,
  buildMonthGrid,
  datesTouched,
  dateKeyOf,
  googleCalendarUrl,
  groupSlots,
  instantFor,
  moveFocus,
  nightsBetween,
  validCheckOuts,
  type DayStatus,
  type Slot,
} from "./calendar-math";

test("month grid starts on Saturday and pads with empty cells", () => {
  const grid = buildMonthGrid("2026-12"); // 1 Dec 2026 is a Tuesday: Sat, Sun, Mon blank
  assert.deepEqual(grid[0].slice(0, 4), [null, null, null, "2026-12-01"]);
  assert.equal(
    grid.every((row) => row.length === 7),
    true,
  );
  assert.equal(grid.flat().filter(Boolean).length, 31);
  assert.equal(buildMonthGrid("2026-08")[0][0], "2026-08-01"); // 1 Aug 2026 is a Saturday: no padding
});

test("Dhaka conversions are exact", () => {
  assert.equal(instantFor("2026-12-20", 30).toISOString(), "2026-12-19T18:30:00.000Z");
  assert.equal(dateKeyOf(new Date("2026-12-19T18:30:00Z")), "2026-12-20");
  assert.equal(addMonths("2026-12", 2), "2027-02");
  assert.equal(nightsBetween("2026-12-24", "2026-12-27"), 3);
});

test("keyboard navigation follows the grid pattern", () => {
  assert.equal(moveFocus("2026-12-10", "ArrowRight"), "2026-12-11");
  assert.equal(moveFocus("2026-12-10", "ArrowUp"), "2026-12-03");
  assert.equal(moveFocus("2026-12-10", "Home"), "2026-12-05"); // Thursday -> that week's Saturday
  assert.equal(moveFocus("2026-12-10", "End"), "2026-12-11"); // Friday
  assert.equal(moveFocus("2026-01-31", "PageDown"), "2026-02-28");
  assert.equal(moveFocus("2026-12-10", "PageUp"), "2026-11-10");
  assert.equal(moveFocus("2026-12-10", "x"), null);
});

const open = (...dates: string[]): Record<string, { status: DayStatus }> =>
  Object.fromEntries(dates.map((date) => [date, { status: "AVAILABLE" as const }]));

test("valid check-outs stop at the first unavailable night and honour min/max stay", () => {
  const days = {
    ...open("2026-12-24", "2026-12-25", "2026-12-26"),
    "2026-12-27": { status: "BOOKED" as const },
  };
  assert.deepEqual(
    [...validCheckOuts("2026-12-24", days, null, null)],
    ["2026-12-25", "2026-12-26", "2026-12-27"],
  ); // 27th is a valid check-out (turn-over)
  assert.deepEqual([...validCheckOuts("2026-12-24", days, 2, 2)], ["2026-12-26"]);
  assert.deepEqual([...validCheckOuts("2026-12-27", days, null, null)], []);
  assert.deepEqual(
    [...validCheckOuts("2026-12-24", open("2026-12-24"), null, null)],
    ["2026-12-25"],
  ); // unknown later days stop the walk
});

const slot = (hour: number, status: Slot["status"] = "AVAILABLE"): Slot => ({
  startAt: instantFor("2026-12-22", hour * 60).toISOString(),
  endAt: instantFor("2026-12-22", hour * 60 + 60).toISOString(),
  startMinutes: hour * 60,
  status,
});

test("slots are grouped by part of day and extendable only over back-to-back free slots", () => {
  const slots = [slot(9), slot(10), slot(11, "BOOKED"), slot(13), slot(14), slot(18)];
  assert.deepEqual(
    groupSlots(slots).map((group) => [group.part, group.slots.length]),
    [
      ["morning", 3],
      ["afternoon", 2],
      ["evening", 1],
    ],
  );
  assert.deepEqual(allowedSlotCounts(slots, 0, 60, false, 1, 4), [1, 2]); // 11:00 is booked
  assert.deepEqual(allowedSlotCounts(slots, 3, 60, false, 2, null), [2]); // min 2 hours; 13:00 + 14:00, then 18:00 is not contiguous
  assert.deepEqual(allowedSlotCounts(slots, 0, 60, true, null, null), [1]);
  assert.deepEqual(allowedSlotCounts(slots, 2, 60, false, null, null), []);
});

test("Google Calendar link carries UTC times, the Dhaka zone and escaped text", () => {
  const url = new URL(
    googleCalendarUrl({
      title: "Lake house & spa",
      startAt: "2026-12-24T08:00:00.000Z",
      endAt: "2026-12-26T06:00:00.000Z",
      location: "Gulshan, Dhaka",
    }),
  );
  assert.equal(url.searchParams.get("action"), "TEMPLATE");
  assert.equal(url.searchParams.get("dates"), "20261224T080000Z/20261226T060000Z");
  assert.equal(url.searchParams.get("text"), "Lake house & spa");
  assert.equal(url.searchParams.get("ctz"), "Asia/Dhaka");
});

test("datesTouched covers every local date an interval overlaps, excluding an end at midnight", () => {
  assert.deepEqual(
    datesTouched(
      instantFor("2026-12-24", 14 * 60).toISOString(),
      instantFor("2026-12-26", 12 * 60).toISOString(),
    ),
    ["2026-12-24", "2026-12-25", "2026-12-26"],
  );
  assert.deepEqual(
    datesTouched(instantFor("2026-12-24").toISOString(), instantFor("2026-12-25").toISOString()),
    ["2026-12-24"],
  );
});
