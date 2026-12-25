import assert from "node:assert/strict";
import test from "node:test";
import { ValidationError } from "../../core/errors";
import { serializeListing, type ListingWithDetails } from "../listings/listings.serializers";
import {
  parseCreateExperienceRequest,
  parseExperience,
  parseUpdateExperienceRequest,
} from "./experiences.validation";

const valid = {
  title: "Old Dhaka food walk",
  description: "Taste eight dishes with someone who grew up here.",
  address: "Shop 4, Nazira Bazar Road",
  city: "Dhaka",
  area: "Old Dhaka",
  latitude: "23.7189",
  longitude: 90.4043,
  price: "1200",
  category: "FOOD",
  durationMinutes: "120",
  maxGuests: 8,
  hostStory: "I have cooked in this street for ten years.",
  languages: ["Bangla", " English "],
  included: ["All tastings"],
  itinerary: [
    { title: "Meet", minutes: 20, text: "Tea first" },
    { title: "Walk", minutes: "100", text: "" },
  ],
  meetingPoint: "Blue gate beside the tea stall",
};
const fieldsOf = (body: Record<string, unknown>) => {
  try {
    parseExperience(body);
    return [];
  } catch (error) {
    assert.ok(error instanceof ValidationError);
    return error.details.map((issue) => issue.field);
  }
};

test("a complete experience is normalised", () => {
  const result = parseExperience(valid);
  assert.equal(result.durationMinutes, 120);
  assert.equal(result.cutoffMinutes, 180);
  assert.deepEqual(result.languages, ["Bangla", "English"]);
  assert.deepEqual(result.whatToBring, []);
  assert.deepEqual(result.itinerary[1], { title: "Walk", minutes: 100, text: "" });
});

test("missing essentials are all reported together", () => {
  const fields = fieldsOf({});
  for (const field of [
    "title",
    "description",
    "latitude",
    "price",
    "category",
    "durationMinutes",
    "maxGuests",
    "hostStory",
    "meetingPoint",
    "languages",
    "itinerary",
  ])
    assert.ok(fields.includes(field), field);
});

test("limits: length, 15-minute steps, cut-off, guests and price", () => {
  assert.deepEqual(fieldsOf({ ...valid, durationMinutes: 125 }), ["durationMinutes"]);
  assert.deepEqual(fieldsOf({ ...valid, durationMinutes: 13 * 60 }), ["durationMinutes"]);
  assert.deepEqual(fieldsOf({ ...valid, cutoffMinutes: 10 }), ["cutoffMinutes"]);
  assert.deepEqual(fieldsOf({ ...valid, maxGuests: 0 }), ["maxGuests"]);
  assert.deepEqual(fieldsOf({ ...valid, price: 0 }), ["price"]);
});

test("the itinerary must fit in the experience", () => {
  assert.deepEqual(fieldsOf({ ...valid, durationMinutes: 90 }), ["itinerary"]);
  assert.deepEqual(fieldsOf({ ...valid, itinerary: [{ title: "", minutes: 20 }] }), [
    "itinerary[0].title",
  ]);
});

test("requests refuse unknown fields and statuses a host may not set", () => {
  assert.throws(
    () => parseCreateExperienceRequest({ ...valid, status: "PUBLISHED" }),
    ValidationError,
  );
  assert.throws(() => parseCreateExperienceRequest({ ...valid, providerId: "x" }), ValidationError);
  assert.throws(() => parseUpdateExperienceRequest({}), ValidationError);
  assert.equal(parseCreateExperienceRequest(valid).status, "DRAFT");
  assert.deepEqual(parseUpdateExperienceRequest({ status: "ARCHIVED" }), {
    changes: {},
    status: "ARCHIVED",
    coverPhotoUrl: undefined,
  });
});

test("the public never sees the meeting point or street address; the owner does", () => {
  const { latitude, longitude, price, address, city, area, title, description, ...details } =
    parseExperience(valid);
  const listing = {
    title,
    description,
    address,
    city,
    area,
    latitude,
    longitude,
    price,
    listingType: "EXPERIENCE",
    publicLatitude: 23.72,
    publicLongitude: 90.4,
    longTermDetails: null,
    shortTermDetails: null,
    experienceDetails: details,
    extraCharges: [],
    media: [],
    amenities: [],
  } as unknown as ListingWithDetails;
  const shown = JSON.stringify(serializeListing(listing));
  for (const secret of ["Nazira Bazar Road", "Blue gate", "23.7189"])
    assert.equal(shown.includes(secret), false, secret);
  const owner = JSON.stringify(serializeListing(listing, true));
  for (const secret of ["Nazira Bazar Road", "Blue gate", "23.7189"])
    assert.equal(owner.includes(secret), true, secret);
});
