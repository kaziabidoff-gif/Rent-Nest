import test from "node:test";
import assert from "node:assert/strict";
import { type Listing } from "../listings/listings.types";
import {
  applyTravelTime,
  countByKind,
  isTrip,
  mixKinds,
  sortListings,
  withinDistance,
} from "./explore-items";

function listing(id: string, listingType: string, lat: number, lng: number, price: number) {
  return { id, listingType, publicLatitude: lat, publicLongitude: lng, price } as Listing;
}

const walk = listing("walk", "EXPERIENCE", 23.75, 90.38, 800);
const boat = listing("boat", "EXPERIENCE", 25.1, 92.12, 2400);
const loft = listing("loft", "SHORT_TERM", 23.79, 90.4, 500);
const flat = listing("flat", "LONG_TERM", 23.746, 90.377, 28000);
const all = [walk, boat, loft, flat];
const home = { lat: 23.747, lng: 90.376 };

test("only a far away experience is a trip", () => {
  assert.deepEqual(all.filter(isTrip), [boat]);
});

test("each kind is counted", () => {
  assert.deepEqual(countByKind(all), { all: 4, experience: 2, stay: 1, rent: 1 });
});

test("the distance filter needs a starting point", () => {
  assert.deepEqual(withinDistance(all, null, 1), all);
  assert.deepEqual(withinDistance(all, home, 1), [walk, flat]);
});

test("listings sort by distance or price, and keep their order without a starting point", () => {
  assert.deepEqual(sortListings(all, "nearest", null), all);
  assert.deepEqual(sortListings(all, "nearest", home), [flat, walk, loft, boat]);
  assert.deepEqual(sortListings(all, "price_asc", null), [loft, walk, boat, flat]);
});

test("the travel time filter only changes homes to rent", () => {
  assert.deepEqual(applyTravelTime(all, null, 30), all);
  assert.deepEqual(applyTravelTime(all, new Map([["flat", 45]]), 30), [walk, boat, loft]);
  assert.deepEqual(applyTravelTime(all, new Map([["flat", 25]]), 30), all);
});

test("near you takes each kind in turn", () => {
  assert.deepEqual(mixKinds(all), [walk, flat, loft, boat]);
});
