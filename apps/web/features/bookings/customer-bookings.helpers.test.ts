import assert from "node:assert/strict";
import test from "node:test";
import {
  bookingDisplayPrice,
  bookingStatusKey,
  bookingStatusTone,
  canCustomerCancelBooking,
  canCustomerRequestReschedule,
  canCustomerRequestVisitCancel,
  formatBookingRange,
  latestVisitMessage,
  sortBookings,
  sortVisits,
  toIsoDhaka,
  visitStatusKey,
  visitStatusTone,
} from "./customer-bookings.helpers";
import type { CustomerBooking, CustomerVisit } from "./customer-bookings.types";

const future = "2027-01-10T10:00:00.000Z";
const later = "2027-01-12T10:00:00.000Z";
const nowMs = Date.parse("2026-12-26T00:00:00.000Z");

function makeBooking(overrides: Partial<CustomerBooking> = {}): CustomerBooking {
  return {
    id: "b1",
    bookingReference: "RN-1234",
    startAt: future,
    endAt: later,
    guestCount: 2,
    totalPrice: "5000",
    currency: "BDT",
    status: "CONFIRMED",
    expiresAt: null,
    checkedInAt: null,
    listing: {
      id: "l1",
      title: "Lakeview flat",
      city: "Dhaka",
      area: "Gulshan",
      listingType: "SHORT_TERM",
      price: "2500",
      shortTermDetails: { pricingUnit: "DAY", durationUnit: "NIGHT" },
    },
    payment: { paid: "5000", refund: null },
    ...overrides,
  };
}

function makeVisit(overrides: Partial<CustomerVisit> = {}): CustomerVisit {
  return {
    id: "v1",
    status: "APPROVED",
    scheduledAt: future,
    proposedAt: null,
    notes: null,
    inquiry: {
      id: "i1",
      listing: { id: "l2", title: "Sunny apartment", city: "Dhaka", area: "Banani" },
    },
    events: [],
    ...overrides,
  };
}

test("bookingDisplayPrice uses base unit when available and falls back to total", () => {
  const stay = bookingDisplayPrice(makeBooking(), "en");
  assert.equal(stay.unit, "NIGHT");
  assert.equal(stay.amount, "৳2,500");

  const exp = bookingDisplayPrice(
    makeBooking({
      listing: {
        id: "l1",
        title: "Boat ride",
        city: "Dhaka",
        area: "Old Dhaka",
        listingType: "EXPERIENCE",
        price: "800",
      },
    }),
    "bn",
  );
  assert.equal(exp.unit, "PERSON");
  assert.ok(exp.amount.startsWith("৳"));

  const fallback = bookingDisplayPrice(
    makeBooking({
      listing: {
        id: "l1",
        title: "Hall",
        city: "Dhaka",
        area: null,
        listingType: "SHORT_TERM",
      },
    }),
    "en",
  );
  assert.equal(fallback.unit, "TOTAL");
  assert.equal(fallback.amount, "৳5,000");
});

test("status helpers map known statuses and keep unknowns readable", () => {
  assert.equal(bookingStatusKey("AWAITING_PAYMENT"), "bookings.status.AWAITING_PAYMENT");
  assert.equal(bookingStatusKey("UNKNOWN"), null);
  assert.equal(bookingStatusTone("CONFIRMED"), "good");
  assert.equal(bookingStatusTone("AWAITING_PAYMENT"), "warn");
  assert.equal(bookingStatusTone("CANCELLED"), "bad");

  assert.equal(visitStatusKey("RESCHEDULE_PROPOSED"), "visits.status.RESCHEDULE_PROPOSED");
  assert.equal(visitStatusTone("APPROVED"), "good");
  assert.equal(visitStatusTone("RESCHEDULE_PROPOSED"), "warn");
  assert.equal(visitStatusTone("REJECTED"), "bad");
});

test("cancellation and reschedule guards mirror API rules", () => {
  assert.equal(canCustomerCancelBooking(makeBooking(), nowMs), true);
  assert.equal(
    canCustomerCancelBooking(makeBooking({ checkedInAt: "2027-01-10T09:00:00Z" }), nowMs),
    false,
  );
  assert.equal(
    canCustomerCancelBooking(
      makeBooking({ status: "AWAITING_PAYMENT", expiresAt: "2026-12-25T00:00:00Z" }),
      nowMs,
    ),
    false,
  );
  assert.equal(canCustomerCancelBooking(makeBooking({ status: "COMPLETED" }), nowMs), false);

  assert.equal(canCustomerRequestReschedule(makeVisit({ status: "APPROVED" }), nowMs), true);
  assert.equal(canCustomerRequestReschedule(makeVisit({ status: "REQUESTED" }), nowMs), false);
  assert.equal(canCustomerRequestVisitCancel(makeVisit({ status: "REQUESTED" }), nowMs), true);
  assert.equal(canCustomerRequestVisitCancel(makeVisit({ status: "COMPLETED" }), nowMs), false);
});

test("toIsoDhaka converts Asia/Dhaka wall time to UTC ISO and rejects invalid dates", () => {
  assert.equal(toIsoDhaka("2027-01-10T15:30"), "2027-01-10T09:30:00.000Z");
  assert.equal(toIsoDhaka("2027-02-30T10:00"), "");
  assert.equal(toIsoDhaka("bad-value"), "");
});

test("latestVisitMessage returns newest note for the current status only", () => {
  const visit = makeVisit({
    status: "RESCHEDULE_PROPOSED",
    events: [
      {
        id: "e1",
        fromStatus: null,
        toStatus: "REQUESTED",
        scheduledAt: future,
        proposedAt: null,
        message: "Initial note",
        createdAt: "2026-12-20T00:00:00Z",
      },
      {
        id: "e2",
        fromStatus: "REQUESTED",
        toStatus: "RESCHEDULE_PROPOSED",
        scheduledAt: future,
        proposedAt: later,
        message: "Can we meet at 4 PM?",
        createdAt: "2026-12-21T00:00:00Z",
      },
    ],
  });
  assert.equal(latestVisitMessage(visit), "Can we meet at 4 PM?");
});

test("sorting puts actionable items first and range formatter handles same/multi-day", () => {
  const bookings = sortBookings([
    makeBooking({ id: "done", status: "COMPLETED" }),
    makeBooking({ id: "pay", status: "AWAITING_PAYMENT" }),
    makeBooking({ id: "conf", status: "CONFIRMED" }),
  ]);
  assert.deepEqual(
    bookings.map((b) => b.id),
    ["pay", "conf", "done"],
  );

  const visits = sortVisits([
    makeVisit({ id: "done", status: "COMPLETED" }),
    makeVisit({ id: "prop", status: "RESCHEDULE_PROPOSED" }),
    makeVisit({ id: "ok", status: "APPROVED" }),
  ]);
  assert.deepEqual(
    visits.map((v) => v.id),
    ["prop", "ok", "done"],
  );

  const rangeEn = formatBookingRange("en", "2027-01-10T04:00:00Z", "2027-01-10T06:00:00Z");
  assert.ok(rangeEn.includes("–"));
  const rangeBn = formatBookingRange("bn", "2027-01-10T04:00:00Z", "2027-01-12T04:00:00Z");
  assert.ok(rangeBn.includes("–"));
});
