import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSlotMonth,
  buildStayMonth,
  stayUnit,
  validateStayDays,
} from "./availability.calendar";
import {
  addDays,
  addMonths,
  dateKeyOf,
  datesOfMonth,
  instantFor,
  isDateKey,
  isMonthKey,
  minutesOf,
  weekdayOf,
} from "./availability.dhaka-time";
import { buildIcs, escapeText, foldLine } from "./availability.ics";
import { weeklyWindows, type RuleRow } from "./availability.rules";
import { buildDaySlots, validateSlotSpan } from "./availability.slots";
import { isWithinAvailabilityRules } from "./availability.time-rules";
import { parseBlockedPeriod, parseWeeklyHours } from "./availability.validation";

const time = (value: string) => new Date(`1970-01-01T${value}:00.000Z`);
const everyDay = (start: string, end: string): RuleRow[] =>
  [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: time(start),
    endTime: time(end),
    isAvailable: true,
  }));
const NOW = new Date("2026-12-19T04:00:00Z"); // 10:00 on Saturday 2026-12-19 in Dhaka

test("Dhaka time helpers convert instants and dates without DST", () => {
  assert.equal(dateKeyOf(new Date("2026-12-19T18:30:00Z")), "2026-12-20");
  assert.equal(minutesOf(new Date("2026-12-19T18:30:00Z")), 30);
  assert.equal(instantFor("2026-12-20", 30).toISOString(), "2026-12-19T18:30:00.000Z");
  assert.equal(weekdayOf("2026-12-19"), 6);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(datesOfMonth("2028-02").length, 29);
  assert.equal(datesOfMonth("2026-02").length, 28);
  assert.equal(datesOfMonth("2026-04").length, 30);
  assert.equal(datesOfMonth("2026-12").length, 31);
});

test("date and month keys reject impossible values", () => {
  assert.equal(isDateKey("2026-02-29"), false);
  assert.equal(isDateKey("2028-02-29"), true);
  assert.equal(isDateKey("2026-13-01"), false);
  assert.equal(isDateKey("26-1-1"), false);
  assert.equal(isMonthKey("2026-00"), false);
  assert.equal(isMonthKey("2026-12"), true);
});

test("weekly windows treat 23:59 as midnight and merge touching ranges", () => {
  const weekly = weeklyWindows([
    { dayOfWeek: 1, startTime: time("09:00"), endTime: time("12:00") },
    { dayOfWeek: 1, startTime: time("12:00"), endTime: time("23:59") },
    { dayOfWeek: 2, startTime: time("10:00"), endTime: time("11:00"), isAvailable: false },
  ]);
  assert.deepEqual(weekly[1], [{ start: 540, end: 1440 }]);
  assert.deepEqual(weekly[2], []);
});

test("legacy isWithinAvailabilityRules keeps its behaviour and accepts a window that ends at midnight", () => {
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
  const late = everyDay("20:00", "23:59");
  assert.equal(
    isWithinAvailabilityRules(
      new Date("2026-12-21T16:00:00Z"),
      new Date("2026-12-21T18:00:00Z"),
      late,
    ),
    true,
  ); // 22:00-24:00 Dhaka
  assert.equal(
    isWithinAvailabilityRules(
      new Date("2026-12-21T16:00:00Z"),
      new Date("2026-12-21T19:00:00Z"),
      late,
    ),
    false,
  ); // runs into the next, closed-until-20:00 day? 01:00 is closed
});

test("day slots step from the window start, skip a partial last slot and mark status", () => {
  const weekly = weeklyWindows(everyDay("09:00", "12:30"));
  const booked = [
    { startAt: instantFor("2026-12-21", 10 * 60), endAt: instantFor("2026-12-21", 11 * 60) },
  ];
  const blocked = [
    { startAt: instantFor("2026-12-21", 11 * 60), endAt: instantFor("2026-12-21", 12 * 60) },
  ];
  const slots = buildDaySlots("2026-12-21", {
    now: NOW,
    weekly,
    slotMinutes: 60,
    bookings: booked,
    blocked,
  });
  assert.deepEqual(
    slots.map((slot) => [slot.startMinutes, slot.status]),
    [
      [540, "AVAILABLE"],
      [600, "BOOKED"],
      [660, "BLOCKED"],
    ],
  );
});

test("slots earlier than now are PAST and ones beyond the booking window are OUT_OF_RANGE", () => {
  const weekly = weeklyWindows(everyDay("08:00", "12:00"));
  const today = buildDaySlots("2026-12-19", {
    now: NOW,
    weekly,
    slotMinutes: 60,
    bookings: [],
    blocked: [],
  });
  assert.deepEqual(
    today.map((slot) => slot.status),
    ["PAST", "PAST", "PAST", "AVAILABLE"],
  ); // now is 10:00; a slot starting at 10:00 has already started
  const far = buildDaySlots("2028-01-01", {
    now: NOW,
    weekly,
    slotMinutes: 60,
    bookings: [],
    blocked: [],
  });
  assert.ok(far.every((slot) => slot.status === "OUT_OF_RANGE"));
});

test("a booking ending exactly when a slot starts does not block it", () => {
  const weekly = weeklyWindows(everyDay("09:00", "12:00"));
  const booked = [
    { startAt: instantFor("2026-12-22", 9 * 60), endAt: instantFor("2026-12-22", 10 * 60) },
  ];
  const statuses = buildDaySlots("2026-12-22", {
    now: NOW,
    weekly,
    slotMinutes: 60,
    bookings: booked,
    blocked: [],
  }).map((slot) => slot.status);
  assert.deepEqual(statuses, ["BOOKED", "AVAILABLE", "AVAILABLE"]);
});

test("slot month summarises closed, past, full, limited and available days", () => {
  const rules = everyDay("09:00", "11:00").filter((rule) => rule.dayOfWeek !== 5); // closed Fridays
  const weekly = weeklyWindows(rules);
  const bookings = [
    { startAt: instantFor("2026-12-21", 9 * 60), endAt: instantFor("2026-12-21", 11 * 60) }, // Monday: all booked
    { startAt: instantFor("2026-12-22", 9 * 60), endAt: instantFor("2026-12-22", 10 * 60) }, // Tuesday: one booked
  ];
  const blocked = [{ startAt: instantFor("2026-12-23"), endAt: instantFor("2026-12-24") }]; // Wednesday blocked
  const days = Object.fromEntries(
    buildSlotMonth("2026-12", { now: NOW, weekly, slotMinutes: 60, bookings, blocked }).map(
      (day) => [day.date, day],
    ),
  );
  assert.equal(days["2026-12-18"].status, "PAST");
  assert.equal(days["2026-12-25"].status, "CLOSED"); // Friday
  assert.equal(days["2026-12-21"].status, "FULL");
  assert.equal(days["2026-12-22"].status, "LIMITED");
  assert.equal(days["2026-12-22"].openSlots, 1);
  assert.equal(days["2026-12-23"].status, "BLOCKED");
  assert.equal(days["2026-12-24"].status, "AVAILABLE");
  assert.equal(days["2026-12-19"].status, "PAST"); // 10:00 now, window ends 11:00 -> only the 10:00 slot, which has started
});

test("stay month marks booked nights, supports turn-over and respects closed weekdays", () => {
  const weekly = weeklyWindows(everyDay("00:00", "23:59").filter((rule) => rule.dayOfWeek !== 2)); // closed Tuesdays
  const checkIn = 14 * 60;
  const checkOut = 12 * 60;
  const bookings = [
    { startAt: instantFor("2026-12-24", checkIn), endAt: instantFor("2026-12-26", checkOut) },
  ]; // nights of 24 and 25
  const days = Object.fromEntries(
    buildStayMonth("2026-12", {
      now: NOW,
      weekly,
      checkInMinutes: checkIn,
      checkOutMinutes: checkOut,
      bookings,
      blocked: [],
    }).map((day) => [day.date, day.status]),
  );
  assert.equal(days["2026-12-23"], "AVAILABLE");
  assert.equal(days["2026-12-24"], "BOOKED");
  assert.equal(days["2026-12-25"], "BOOKED");
  assert.equal(days["2026-12-26"], "AVAILABLE"); // turn-over: 12:00 check-out, 14:00 check-in
  assert.equal(days["2026-12-22"], "CLOSED"); // Tuesday
  assert.equal(days["2026-12-18"], "PAST");
  assert.equal(days["2026-12-19"], "AVAILABLE"); // 14:00 check-in is still ahead of 10:00 now
  const unit = stayUnit("2026-12-24", checkIn, checkOut);
  assert.equal(unit.startAt.toISOString(), "2026-12-24T08:00:00.000Z");
  assert.equal(unit.endAt.toISOString(), "2026-12-25T06:00:00.000Z");
});

test("stay days must all be open on the weekly schedule; check-out day may be closed", () => {
  const weekly = weeklyWindows(everyDay("00:00", "23:59").filter((rule) => rule.dayOfWeek !== 2)); // Tuesdays closed (2026-12-22)
  assert.equal(
    validateStayDays(instantFor("2026-12-20", 14 * 60), instantFor("2026-12-22", 12 * 60), weekly),
    null,
  ); // nights of Sun, Mon; checkout on closed Tuesday
  assert.match(
    validateStayDays(
      instantFor("2026-12-21", 14 * 60),
      instantFor("2026-12-23", 12 * 60),
      weekly,
    ) ?? "",
    /closed/,
  );
});

test("slot spans must be whole sessions on the grid inside one window", () => {
  const weekly = weeklyWindows(everyDay("09:00", "17:00"));
  const at = (hour: number, minute = 0) => instantFor("2026-12-22", hour * 60 + minute);
  assert.equal(validateSlotSpan(at(9), at(11), weekly, 60, false), null);
  assert.match(validateSlotSpan(at(9, 30), at(10, 30), weekly, 60, false) ?? "", /listed start/);
  assert.match(validateSlotSpan(at(9), at(10, 30), weekly, 60, false) ?? "", /steps of 60/);
  assert.match(validateSlotSpan(at(16), at(18), weekly, 60, false) ?? "", /opening hours/);
  assert.match(validateSlotSpan(at(9), at(11), weekly, 90, true) ?? "", /90-minute/);
  assert.equal(validateSlotSpan(at(9), at(10, 30), weekly, 90, true), null);
  const overnight = weeklyWindows(everyDay("00:00", "23:59"));
  assert.match(
    validateSlotSpan(
      instantFor("2026-12-22", 23 * 60),
      instantFor("2026-12-23", 60),
      overnight,
      60,
      false,
    ) ?? "",
    /same day/,
  );
  assert.equal(
    validateSlotSpan(
      instantFor("2026-12-22", 23 * 60),
      instantFor("2026-12-23"),
      overnight,
      60,
      false,
    ),
    null,
  );
});

test("weekly hours validation accepts good input and rejects bad windows", () => {
  const good = parseWeeklyHours({
    days: [
      {
        dayOfWeek: 1,
        windows: [
          { start: "09:00", end: "12:00" },
          { start: "13:00", end: "24:00" },
        ],
      },
      { dayOfWeek: 2, windows: [] },
    ],
  });
  assert.deepEqual(good.errors, []);
  assert.deepEqual(good.data?.[0].windows, [
    { start: 540, end: 720 },
    { start: 780, end: 1440 },
  ]);
  assert.ok(
    parseWeeklyHours({ days: [{ dayOfWeek: 1, windows: [{ start: "12:00", end: "09:00" }] }] })
      .errors.length,
  );
  assert.ok(
    parseWeeklyHours({
      days: [
        {
          dayOfWeek: 1,
          windows: [
            { start: "09:00", end: "12:00" },
            { start: "11:00", end: "13:00" },
          ],
        },
      ],
    }).errors.length,
  );
  assert.ok(parseWeeklyHours({ days: [{ dayOfWeek: 7, windows: [] }] }).errors.length);
  assert.ok(
    parseWeeklyHours({
      days: [
        { dayOfWeek: 1, windows: [] },
        { dayOfWeek: 1, windows: [] },
      ],
    }).errors.length,
  );
  assert.ok(
    parseWeeklyHours({ days: [{ dayOfWeek: 1, windows: [{ start: "9am", end: "5pm" }] }] }).errors
      .length,
  );
  assert.ok(
    parseWeeklyHours({
      days: [
        {
          dayOfWeek: 1,
          windows: Array.from({ length: 5 }, (_, i) => ({ start: `0${i}:00`, end: `0${i}:30` })),
        },
      ],
    }).errors.length,
  );
  assert.ok(parseWeeklyHours({}).errors.length);
});

test("blocked period validation checks order, past and length", () => {
  assert.deepEqual(
    parseBlockedPeriod(
      {
        startAt: "2026-12-24T00:00:00Z",
        endAt: "2026-12-26T00:00:00Z",
        reason: "  Family  event ",
      },
      NOW,
    ).data?.reason,
    "Family event",
  );
  assert.ok(
    parseBlockedPeriod({ startAt: "2026-12-26T00:00:00Z", endAt: "2026-12-24T00:00:00Z" }, NOW)
      .errors.length,
  );
  assert.ok(
    parseBlockedPeriod({ startAt: "2026-01-01T00:00:00Z", endAt: "2026-01-02T00:00:00Z" }, NOW)
      .errors.length,
  );
  assert.ok(
    parseBlockedPeriod({ startAt: "2026-12-24T00:00:00Z", endAt: "2028-12-24T00:00:00Z" }, NOW)
      .errors.length,
  );
  assert.ok(
    parseBlockedPeriod({ startAt: "nope", endAt: "2026-12-26T00:00:00Z" }, NOW).errors.length,
  );
});

test("ICS output escapes text, uses CRLF and UTC stamps, and folds long lines on character boundaries", () => {
  const ics = buildIcs({
    uid: "abc@rentnest",
    summary: 'Stay, Gulshan; "Lake" view',
    description: "Line 1\nLine 2",
    startAt: new Date("2026-12-24T08:00:00Z"),
    endAt: new Date("2026-12-26T06:00:00Z"),
    now: new Date("2026-12-19T04:00:00Z"),
  });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART:20261224T080000Z\r\n"));
  assert.ok(ics.includes("DTEND:20261226T060000Z\r\n"));
  assert.ok(ics.includes('SUMMARY:Stay\\, Gulshan\\; "Lake" view\r\n'));
  assert.ok(ics.includes("DESCRIPTION:Line 1\\nLine 2\r\n"));
  assert.equal(escapeText("a\\b"), "a\\\\b");
  const folded = foldLine(`SUMMARY:${"বাংলা".repeat(30)}`);
  for (const line of folded.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(folded.replace(/\r\n /g, ""), `SUMMARY:${"বাংলা".repeat(30)}`);
});
