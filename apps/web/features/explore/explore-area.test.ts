import assert from "node:assert/strict";
import test from "node:test";
import { areaQuery } from "./explore-area";

const area = { north: 23.76, south: 23.74, east: 90.39, west: 90.37 };

test("an area search keeps the filters and adds the four edges", () => {
  const query = new URLSearchParams(areaQuery("q=room&maxPrice=5000&amenities=wifi,ac", area));
  assert.deepEqual(Object.fromEntries(query), {
    q: "room",
    maxPrice: "5000",
    amenities: "wifi,ac",
    north: "23.76",
    south: "23.74",
    east: "90.39",
    west: "90.37",
  });
});

test("an area search asks for every kind, from the first page, without the page's own settings", () => {
  const query = new URLSearchParams(
    areaQuery("type=SHORT_TERM&show=EXPERIENCE&view=map&page=3&listing=1&lat=2&lng=3", area),
  );
  assert.deepEqual([...query.keys()], ["north", "south", "east", "west"]);
});
