import assert from "node:assert/strict";
import test from "node:test";
import { notificationPath, type LinkFacts } from "./notifications.links";

const facts: LinkFacts = {
  asCustomer: new Set(["mine"]),
  listings: new Map([
    ["live", { listingType: "SHORT_TERM", status: "PUBLISHED" }],
    ["back", { listingType: "LONG_TERM", status: "REJECTED" }],
  ]),
};
const path = (relatedEntityType: string | null, relatedEntityId: string | null) =>
  notificationPath({ relatedEntityType, relatedEntityId }, facts);

test("a booking, inquiry or visit opens on the side of the person asking", () => {
  assert.equal(path("BOOKING", "mine"), "/bookings/mine");
  assert.equal(path("BOOKING", "theirs"), "/provider/bookings/theirs");
  assert.equal(path("INQUIRY", "theirs"), "/provider/inquiries/theirs");
  assert.equal(path("VISIT", "mine"), "/visits/mine");
});

test("a listing opens its public page when live and its editor when not", () => {
  assert.equal(path("LISTING", "live"), "/listings/live");
  assert.equal(path("LISTING", "back"), "/host/listings/back/edit");
  assert.equal(path("LISTING", "gone"), null);
});

test("account messages open their section, and a broadcast opens nothing", () => {
  assert.equal(path("PROVIDER_PROFILE", null), "/admin/hosts");
  assert.equal(path("PROVIDER_PROFILE", "p1"), "/host/apply");
  assert.equal(path("REMINDER", "r1"), "/dashboard/reminders");
  assert.equal(path(null, null), null);
});
