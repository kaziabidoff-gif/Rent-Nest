// Feature 4: Notifications, Calendar & Reminders (Maisha)
import test from "node:test";
import assert from "node:assert/strict";
import { suggestReminderTime, toDhakaIso, toFormValues } from "./feature4-reminders-dates";

const NOW = new Date("2026-12-19T06:00:00Z"); // 12:00 in Dhaka

test("form values are Bangladesh time in both directions", () => {
  assert.equal(
    new Date(toDhakaIso("2026-12-20", "00:30")).toISOString(),
    "2026-12-19T18:30:00.000Z",
  );
  assert.deepEqual(toFormValues(new Date("2026-12-19T18:30:00Z")), {
    date: "2026-12-20",
    time: "00:30",
  });
});

test("reminders are suggested a day before, or an hour before when it is soon", () => {
  assert.deepEqual(suggestReminderTime({ at: "2026-12-22T04:00:00Z", allDay: false }, NOW), {
    date: "2026-12-21",
    time: "10:00",
  });
  assert.deepEqual(suggestReminderTime({ at: "2026-12-19T10:00:00Z", allDay: false }, NOW), {
    date: "2026-12-19",
    time: "15:00",
  });
  assert.equal(suggestReminderTime({ at: "2026-12-19T06:30:00Z", allDay: false }, NOW), null);
});

test("rent reminders are at 9 am the day before", () => {
  assert.deepEqual(suggestReminderTime({ at: "2027-01-04T18:00:00Z", allDay: true }, NOW), {
    date: "2027-01-04",
    time: "09:00",
  });
  assert.equal(suggestReminderTime({ at: "2026-12-18T18:00:00Z", allDay: true }, NOW), null);
});
