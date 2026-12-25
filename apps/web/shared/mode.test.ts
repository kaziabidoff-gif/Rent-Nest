import test from "node:test";
import assert from "node:assert/strict";
import { homeForMode, modeForPath, landingPath } from "./mode";

test("each path belongs to a mode, and the application page to neither", () => {
  assert.equal(modeForPath("/host"), "host");
  assert.equal(modeForPath("/host/venues/123/edit"), "host");
  assert.equal(modeForPath("/host/apply"), null);
  assert.equal(modeForPath("/provider/bookings/123"), "host");
  assert.equal(modeForPath("/dashboard"), "customer");
  assert.equal(modeForPath("/dashboard/saved"), "customer");
  assert.equal(modeForPath("/map"), null);
  assert.equal(modeForPath("/listings/abc"), null);
});

test("the remembered mode decides the home page", () => {
  assert.equal(homeForMode("host"), "/host");
  assert.equal(homeForMode("customer"), "/dashboard");
});

test("admins land on their dashboard, everyone else on Explore", () => {
  assert.equal(landingPath(["CUSTOMER", "ADMIN"]), "/admin");
  assert.equal(landingPath(["CUSTOMER", "PROVIDER"]), "/listings");
  assert.equal(landingPath([]), "/listings");
});
