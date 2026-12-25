import test from "node:test";
import assert from "node:assert/strict";
import { boundsAround, haversineMeters, withinRadius } from "./geo";

const centre = { lat: 23.8103, lng: 90.4125 };

test("haversine is zero for the same point and about 111 km per degree of latitude", () => {
  assert.equal(haversineMeters(centre, centre), 0);
  const oneDegree = haversineMeters({ lat: 23, lng: 90 }, { lat: 24, lng: 90 });
  assert.ok(Math.abs(oneDegree - 111_195) < 300);
});

test("only listings within 1 km of the centre are kept", () => {
  const near = { id: "near", publicLatitude: centre.lat + 0.005, publicLongitude: centre.lng }; // ~556 m
  const far = { id: "far", publicLatitude: centre.lat + 0.02, publicLongitude: centre.lng }; // ~2.2 km
  const unmapped = { id: "none", publicLatitude: null, publicLongitude: null };
  assert.deepEqual(
    withinRadius([near, far, unmapped], centre, 1000).map((item) => item.id),
    ["near"],
  );
});

test("the bounding box contains the circle", () => {
  const box = boundsAround(centre, 1000);
  assert.ok(
    box.north > centre.lat &&
      box.south < centre.lat &&
      box.east > centre.lng &&
      box.west < centre.lng,
  );
  assert.ok(haversineMeters(centre, { lat: box.north, lng: centre.lng }) >= 999);
});
