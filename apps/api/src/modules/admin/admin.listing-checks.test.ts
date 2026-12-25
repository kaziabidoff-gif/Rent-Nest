import assert from "node:assert/strict";
import test from "node:test";
import { checkListing } from "./admin.listing-checks";

const good = {
  title: "Fuchka making at home",
  description: "Learn to make fuchka with our family.",
  photos: 5,
  hasMapPoint: true,
};

test("a complete listing looks fine", () => {
  assert.equal(checkListing(good), "FINE");
});

test("asking for money outside the app comes first", () => {
  const description = "Send the advance by bkash before visiting.";
  assert.equal(checkListing({ ...good, description, photos: 0 }), "PAYMENT");
});

test("hidden contact details are reported", () => {
  assert.equal(checkListing({ ...good, description: "Call me on [hidden]." }), "CONTACT");
});

test("few photos and a missing map point are reported", () => {
  assert.equal(checkListing({ ...good, photos: 2 }), "FEW_PHOTOS");
  assert.equal(checkListing({ ...good, hasMapPoint: false }), "NO_MAP_POINT");
});
