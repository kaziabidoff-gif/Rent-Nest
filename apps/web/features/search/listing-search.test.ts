import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSearch, toQueryString, viewHref } from "./listing-search";

test("the view and the commute are read but never sent to the listings API", () => {
  const search = normalizeSearch({
    view: "map",
    commute: "House 1, Road 2, Banani",
    city: "Dhaka",
  });
  assert.equal(search.view, "map");
  assert.deepEqual(search.commute, { to: "House 1, Road 2, Banani", by: "DRIVE" });
  assert.equal(toQueryString(search), "?city=Dhaka");
});

test("a made-up travel mode or a blank destination is ignored", () => {
  assert.equal(normalizeSearch({ commute: " " }).commute, null);
  assert.equal(normalizeSearch({ commute: "Banani", by: "FLY" }).commute?.by, "DRIVE");
});

test("switching between list and map keeps the filters", () => {
  const search = normalizeSearch({ type: "LONG_TERM", page: "3" });
  assert.equal(viewHref(search, "map"), "/listings?type=LONG_TERM&view=map");
  assert.equal(viewHref(search, "list"), "/listings?type=LONG_TERM");
});
