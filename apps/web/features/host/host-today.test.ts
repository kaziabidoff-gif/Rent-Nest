import assert from "node:assert/strict";
import test from "node:test";
import type { HostSession } from "../experiences/experiences.api";
import { firstName, nextSession, nightsBetween, seatCounts, sessionDay } from "./host-today";

// 12:00 in Dhaka.
const now = new Date("2026-12-24T06:00:00Z");

const session: HostSession = {
  id: "one",
  listing: { id: "listing", title: "Fish curry" },
  startAt: "2026-12-24T11:00:00Z",
  endAt: "2026-12-24T14:00:00Z",
  capacity: 8,
  cancelled: false,
  confirmedSeats: 5,
  heldSeats: 0,
  guests: [
    { bookingId: "a", reference: "RN-A", name: "Nadia Islam", guestCount: 2, checkedInAt: null },
    { bookingId: "b", reference: "RN-B", name: "Arif", guestCount: 1, checkedInAt: "x" },
  ],
};

test("the heading follows the Bangladesh day and the evening", () => {
  assert.equal(sessionDay("2026-12-24T11:00:00Z", now), "tonight");
  assert.equal(sessionDay("2026-12-24T04:00:00Z", now), "today");
  assert.equal(sessionDay("2026-12-24T19:00:00Z", now), "tomorrow");
  assert.equal(sessionDay("2026-12-27T11:00:00Z", now), "later");
});

test("cancelled and empty sessions are skipped", () => {
  const off = { ...session, id: "off", cancelled: true };
  const empty = { ...session, id: "empty", confirmedSeats: 0 };
  assert.equal(nextSession([off, empty, session])?.id, "one");
  assert.equal(nextSession([off, empty]), null);
});

test("seats count the guests who arrived and the seats still open", () => {
  assert.deepEqual(seatCounts(session), { arrived: 1, total: 5, open: 3 });
});

test("nights and first names", () => {
  assert.equal(nightsBetween("2026-12-26T08:00:00Z", "2026-12-28T05:00:00Z"), 2);
  assert.equal(nightsBetween("2026-12-26T04:00:00Z", "2026-12-26T08:00:00Z"), 0);
  assert.equal(firstName("Nadia Islam"), "Nadia");
});
