import assert from "node:assert/strict";
import test from "node:test";
import { WEEK_ORDER } from "./calendar-math";
import { dayIssues, fromDto, hasIssues, openDay, presets, sameModel, toDto } from "./hours-model";

test("API hours become an editable model and back, mapping midnight to 23:59", () => {
  const model = fromDto([
    { dayOfWeek: 1, windows: [{ start: "09:00", end: "24:00" }] },
    { dayOfWeek: 2, windows: [] },
  ]);
  assert.deepEqual(model[1], { open: true, windows: [{ start: "09:00", end: "23:59" }] });
  assert.deepEqual(model[2], { open: false, windows: [] });
  assert.equal(model.length, 7);
  assert.deepEqual(toDto(model)[1], { dayOfWeek: 1, windows: [{ start: "09:00", end: "23:59" }] });
  assert.deepEqual(toDto(model)[0], { dayOfWeek: 0, windows: [] });
});

test("closing a day drops its windows from the payload but opening restores a default range", () => {
  const model = presets.daily();
  model[3] = { ...model[3], open: false };
  assert.deepEqual(toDto(model)[3].windows, []);
  assert.deepEqual(openDay({ open: false, windows: [] }).windows, [
    { start: "09:00", end: "21:00" },
  ]);
});

test("issues flag a reversed range, bad times and overlaps (on the later window)", () => {
  assert.deepEqual(dayIssues({ open: true, windows: [{ start: "18:00", end: "09:00" }] }), {
    0: "end",
  });
  assert.deepEqual(
    dayIssues({
      open: true,
      windows: [
        { start: "09:00", end: "12:00" },
        { start: "11:00", end: "14:00" },
      ],
    }),
    { 1: "overlap" },
  );
  assert.deepEqual(dayIssues({ open: true, windows: [{ start: "", end: "12:00" }] }), {
    0: "format",
  });
  assert.deepEqual(
    dayIssues({
      open: true,
      windows: [
        { start: "09:00", end: "12:00" },
        { start: "12:00", end: "14:00" },
      ],
    }),
    {},
  ); // touching is fine
  assert.deepEqual(dayIssues({ open: false, windows: [{ start: "18:00", end: "09:00" }] }), {}); // closed days are not validated
  assert.equal(hasIssues(presets.daily()), false);
});

test("presets and change detection", () => {
  assert.equal(presets.weekdays().filter((day) => day.open).length, 5);
  assert.equal(presets.weekdays()[5].open, false); // Friday closed
  assert.equal(
    presets.clear().some((day) => day.open),
    false,
  );
  const custom = presets.clear();
  custom[1] = { open: true, windows: [{ start: "10:00", end: "16:00" }] };
  assert.equal(
    presets
      .copyFirst(custom, WEEK_ORDER)
      .every((day) => day.open && day.windows[0].start === "10:00"),
    true,
  );
  assert.equal(
    presets.copyFirst(presets.clear(), WEEK_ORDER).some((day) => day.open),
    false,
  );
  assert.equal(sameModel(presets.daily(), presets.daily()), true);
  assert.equal(sameModel(presets.daily(), presets.weekdays()), false);
});
