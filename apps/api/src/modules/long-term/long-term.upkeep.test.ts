import assert from "node:assert/strict";
import { test } from "node:test";
import type { Listing } from "@prisma/client";
import { heldFields } from "../listings/listings.changes";
import { serializeListing } from "../listings/listings.serializers";
import { listing } from "../listings/listings.test-helpers";

const current = listing() as unknown as Listing;
const unchanged = {
  price: "35000",
  address: "12 Lake Road",
  city: "Dhaka",
  area: "Gulshan",
  latitude: 23.7925123,
  longitude: 90.4078123,
};

test("an edit that keeps the price and address holds nothing back", () => {
  assert.ok(Object.values(heldFields(current, unchanged)).every((value) => value === null));
});

test("only the fields that changed wait for an admin", () => {
  const held = heldFields(current, { ...unchanged, price: "40000", address: "9 Park Road" });
  assert.equal(held.price, "40000");
  assert.equal(held.address, "9 Park Road");
  assert.equal(held.city, null);
  assert.equal(held.latitude, null);
});

test("the public sees only the area of a home, and no photo that is still waiting", () => {
  const home = {
    ...listing(),
    media: [
      { id: "old", isPending: false },
      { id: "new", isPending: true },
    ],
  } as unknown as Parameters<typeof serializeListing>[0];
  const shown = serializeListing(home);
  assert.equal(shown.address, "Gulshan");
  assert.deepEqual(
    shown.media.map((item) => item.id),
    ["old"],
  );
  assert.equal(serializeListing(home, true).address, "12 Lake Road");
});

test("the badge needs an approved host whose ID an admin ticked", () => {
  const badge = (verificationStatus: string, idCheckedAt: Date | null) =>
    serializeListing({
      ...listing(),
      provider: { verificationStatus, idCheckedAt },
    } as unknown as Parameters<typeof serializeListing>[0]).hostIdChecked;
  assert.equal(badge("VERIFIED", null), false);
  assert.equal(badge("REJECTED", new Date()), false);
  assert.equal(badge("VERIFIED", new Date()), true);
});
