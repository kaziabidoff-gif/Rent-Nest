import test from "node:test";
import assert from "node:assert/strict";
import { HOME_KINDS, HOME_MAP_LIMIT, LAUNCH_AREAS, LAUNCH_BOX, homeListHref, homeMapQuery } from "./home-map-query";

test("the map query carries the kind, all four sides of the box and the limit", () => {
  const query = new URLSearchParams(homeMapQuery("venues", { north: 23.8, south: 23.7, east: 90.42, west: 90.36 }));
  assert.equal(query.get("type"), "SHORT_TERM");
  assert.equal(query.get("propertyType"), "VENUE,HALL");
  assert.deepEqual(["north", "south", "east", "west"].map((side) => query.get(side)), ["23.80000", "23.70000", "90.42000", "90.36000"]);
  assert.equal(query.get("limit"), String(HOME_MAP_LIMIT));
});

test("long-term homes appear only when they are chosen", () => {
  assert.deepEqual(HOME_KINDS.filter((kind) => kind.query.includes("LONG_TERM")).map((kind) => kind.id), ["homes"]);
  assert.equal(homeListHref("homes"), "/listings?type=LONG_TERM");
});

test("the opening view holds every launch neighbourhood", () => {
  for (const { box } of LAUNCH_AREAS) {
    assert.ok(box.north > box.south && box.east > box.west);
    assert.ok(LAUNCH_BOX.north >= box.north && LAUNCH_BOX.south <= box.south && LAUNCH_BOX.east >= box.east && LAUNCH_BOX.west <= box.west);
  }
});
