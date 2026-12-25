import assert from "node:assert/strict";
import test from "node:test";
import { quote, QuoteError, type QuoteExtra, type QuoteInput } from "./pricing.quote";

const START = new Date("2026-12-28T04:00:00Z"); // 10:00 in Dhaka
const after = (minutes: number) => new Date(START.getTime() + minutes * 60_000);
const extra = (
  id: string,
  chargeType: QuoteExtra["chargeType"],
  amount: string,
  isMandatory: boolean,
): QuoteExtra => ({ id, name: id, amount, chargeType, isMandatory });
function input(changes: Partial<QuoteInput> = {}): QuoteInput {
  return {
    price: "500",
    pricingUnit: "SESSION",
    durationUnit: "HOUR",
    sessionDurationMinutes: 90,
    startAt: START,
    endAt: after(90),
    guestCount: 2,
    extras: [],
    chosenExtraIds: [],
    ...changes,
  };
}

for (const minutes of [45, 90, 120]) {
  test(`a ${minutes}-minute session costs one session price, not price times hours`, () => {
    const result = quote(input({ sessionDurationMinutes: minutes, endAt: after(minutes) }));
    assert.equal(result.total.toString(), "500");
    assert.equal(result.lines[0].quantity.toString(), "1");
    assert.equal(result.lines[0].unit, "SESSION");
  });
}

test("rejects a time that is not a whole number of sessions", () => {
  assert.throws(
    () => quote(input({ endAt: after(60) })),
    (error: unknown) => error instanceof QuoteError && error.code === "INVALID_SESSION_LENGTH",
  );
  assert.throws(() => quote(input({ sessionDurationMinutes: null })), QuoteError);
});

test("hourly, daily and nightly prices follow the pricing unit", () => {
  assert.equal(
    quote(
      input({ pricingUnit: "HOUR", price: "850", sessionDurationMinutes: null, endAt: after(120) }),
    ).total.toString(),
    "1700",
  );
  const stay = {
    price: "5000",
    pricingUnit: "DAY" as const,
    sessionDurationMinutes: null,
    startAt: new Date("2026-12-28T08:00:00Z"),
    endAt: new Date("2026-12-30T06:00:00Z"),
  };
  const nights = quote(input({ ...stay, durationUnit: "NIGHT" }));
  assert.equal(nights.total.toString(), "10000");
  assert.equal(nights.lines[0].unit, "NIGHT");
});

test("a per-day price booked by the hour costs one day, not one day per hour", () => {
  assert.equal(
    quote(
      input({ price: "3000", pricingUnit: "DAY", sessionDurationMinutes: null, endAt: after(180) }),
    ).total.toString(),
    "3000",
  );
});

test("a mandatory extra is always in the total", () => {
  const result = quote(
    input({
      price: "2000",
      pricingUnit: "HOUR",
      sessionDurationMinutes: null,
      endAt: after(60),
      extras: [extra("cleaning", "FLAT", "300", true)],
    }),
  );
  assert.equal(result.total.toString(), "2300");
  assert.deepEqual(
    result.lines.map((line) => line.kind),
    ["BASE", "EXTRA"],
  );
});

test("each extra type multiplies by the right thing", () => {
  const total = (type: QuoteExtra["chargeType"]) =>
    quote(
      input({ guestCount: 3, extras: [extra("x", type, "100", true)] }),
    ).lines[1].amount.toString();
  assert.equal(total("FLAT"), "100");
  assert.equal(total("PER_HOUR"), "150");
  assert.equal(total("PER_PERSON"), "300");
});

test("an optional extra counts only when chosen, and unknown ids are refused", () => {
  const extras = [extra("lights", "FLAT", "200", false)];
  assert.equal(quote(input({ extras })).total.toString(), "500");
  assert.equal(quote(input({ extras, chosenExtraIds: ["lights"] })).total.toString(), "700");
  assert.equal(
    quote(input({ extras, chosenExtraIds: ["lights", "lights"] })).total.toString(),
    "700",
  );
  assert.throws(
    () => quote(input({ extras, chosenExtraIds: ["gone"] })),
    (error: unknown) => error instanceof QuoteError && error.code === "UNKNOWN_EXTRA_CHARGE",
  );
});

test("the total always equals the rounded lines", () => {
  const result = quote(
    input({
      price: "99.99",
      pricingUnit: "HOUR",
      sessionDurationMinutes: null,
      endAt: after(50),
      extras: [extra("x", "PER_HOUR", "33.33", true)],
    }),
  );
  assert.equal(
    result.total.toString(),
    result.lines[0].amount.add(result.lines[1].amount).toString(),
  );
  assert.ok(result.total.decimalPlaces() <= 2);
});

test("an experience costs its price for each guest, whatever its length", () => {
  const result = quote(input({ price: "850", perPerson: true, guestCount: 3, endAt: after(120) }));
  assert.equal(result.total.toString(), "2550");
  assert.deepEqual([result.lines[0].unit, result.lines[0].quantity.toString()], ["PERSON", "3"]);
});
