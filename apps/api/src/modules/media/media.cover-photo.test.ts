import test from "node:test";
import assert from "node:assert/strict";
import {
  externalCoverKey,
  isExternalCover,
  parseCoverPhotoUrl,
  planCoverPhoto,
  type MediaRow,
} from "./media.cover-photo";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const LISTING = "b1000000-0000-4000-8000-000000000007";
const URL_A =
  "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1600&q=80";
const URL_B = "https://example.com/hall.jpg";

function row(overrides: Partial<MediaRow>): MediaRow {
  return {
    id: "m1",
    storageKey: `listings/${LISTING}/abc-photo.jpg`,
    fileUrl: "https://cdn.test/photo.jpg",
    mediaType: "IMAGE",
    isPrimary: false,
    displayOrder: 0,
    ...overrides,
  };
}

test("cover URL: absent leaves the cover alone; null or blank removes it", () => {
  assert.deepEqual(parseCoverPhotoUrl(undefined), { value: undefined });
  assert.deepEqual(parseCoverPhotoUrl(null), { value: null });
  assert.deepEqual(parseCoverPhotoUrl("   "), { value: null });
});

test("cover URL: accepts https links and trims them", () => {
  assert.equal(parseCoverPhotoUrl(`  ${URL_A}  `).value, URL_A);
});

test("cover URL: rejects non-https, credentials, spaces, non-text and over-long values", () => {
  for (const value of [
    "http://example.com/a.jpg",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "ftp://example.com/a.jpg",
    "example.com/a.jpg",
    "https://user:pass@example.com/a.jpg",
    "https://example.com/a b.jpg",
    42,
    `https://example.com/${"a".repeat(2050)}`,
  ]) {
    const result = parseCoverPhotoUrl(value);
    assert.equal(result.value, undefined, String(value).slice(0, 40));
    assert.ok(result.issue, String(value).slice(0, 40));
  }
});

test("external cover keys are unique and recognisable", () => {
  const key = externalCoverKey(LISTING);
  assert.match(key, new RegExp(`^external/${LISTING}/cover-[0-9a-f-]{36}$`));
  assert.notEqual(key, externalCoverKey(LISTING));
  assert.equal(isExternalCover(key), true);
  assert.equal(isExternalCover(`listings/${LISTING}/x.jpg`), false);
  assert.equal(isExternalCover(`seed/${LISTING}/cover.jpg`), false);
});

test("plan: a listing without photos gets a new primary cover at position 0", () => {
  assert.deepEqual(planCoverPhoto([], URL_A), {
    kind: "create",
    fileUrl: URL_A,
    unsetPrimaryIds: [],
    shiftIds: [],
  });
});

test("plan: the same URL as the current cover changes nothing", () => {
  assert.deepEqual(planCoverPhoto([row({ isPrimary: true, fileUrl: URL_A })], URL_A), {
    kind: "none",
  });
});

test("plan: changing a URL cover updates that row in place", () => {
  const cover = row({
    id: "ext",
    storageKey: `external/${LISTING}/cover-1`,
    isPrimary: true,
    fileUrl: URL_A,
  });
  assert.deepEqual(planCoverPhoto([cover], URL_B), { kind: "update", id: "ext", fileUrl: URL_B });
});

test("plan: a URL never overwrites an uploaded cover; it goes in front and the upload is kept", () => {
  const uploaded = row({ id: "up", isPrimary: true, displayOrder: 0 });
  const second = row({ id: "up2", displayOrder: 1 });
  assert.deepEqual(planCoverPhoto([second, uploaded], URL_B), {
    kind: "create",
    fileUrl: URL_B,
    unsetPrimaryIds: ["up"],
    shiftIds: ["up", "up2"],
  });
});

test("plan: clearing removes only URL covers and promotes the first remaining image", () => {
  const ext = row({
    id: "ext",
    storageKey: `external/${LISTING}/cover-1`,
    isPrimary: true,
    displayOrder: 0,
  });
  const video = row({ id: "vid", mediaType: "VIDEO", displayOrder: 1 });
  const image = row({ id: "img", displayOrder: 2 });
  assert.deepEqual(planCoverPhoto([ext, video, image], null), {
    kind: "remove",
    ids: ["ext"],
    promoteId: "img",
  });
});

test("plan: clearing keeps an uploaded cover and does nothing without URL covers", () => {
  const uploaded = row({ id: "up", isPrimary: true });
  const ext = row({ id: "ext", storageKey: `external/${LISTING}/cover-1`, displayOrder: 1 });
  assert.deepEqual(planCoverPhoto([uploaded, ext], null), {
    kind: "remove",
    ids: ["ext"],
    promoteId: null,
  });
  assert.deepEqual(planCoverPhoto([uploaded], null), { kind: "none" });
});

test("request parsing: coverPhotoUrl is accepted on create and update, and validated", async () => {
  const { parseCreateShortTermRequest, parseUpdateShortTermRequest } =
    await import("../venues/venues.validation");
  const { ValidationError } = await import("../../core/errors");
  const base = {
    title: "Rooftop Futsal Arena",
    description: "A floodlit rooftop futsal pitch for evening games.",
    address: "Road 12, Bashundhara",
    city: "Dhaka",
    price: "2500",
    category: "SPORTS_TURF",
    pricingUnit: "HOUR",
    capacity: "14",
    durationUnit: "HOUR",
    minimumDuration: "1",
    maximumDuration: "3",
  };
  assert.equal(parseCreateShortTermRequest({ ...base, coverPhotoUrl: URL_A }).coverPhotoUrl, URL_A);
  assert.equal(parseCreateShortTermRequest(base).coverPhotoUrl, null);
  assert.throws(
    () => parseCreateShortTermRequest({ ...base, coverPhotoUrl: "http://insecure.test/a.jpg" }),
    (error) =>
      error instanceof ValidationError &&
      error.details.some((issue) => issue.field === "coverPhotoUrl"),
  );

  const onlyCover = parseUpdateShortTermRequest({ coverPhotoUrl: URL_B });
  assert.deepEqual(onlyCover.changes, {});
  assert.equal(onlyCover.coverPhotoUrl, URL_B);
  assert.equal(parseUpdateShortTermRequest({ coverPhotoUrl: "" }).coverPhotoUrl, null);
  assert.equal(parseUpdateShortTermRequest({ title: "New title here" }).coverPhotoUrl, undefined);
  assert.throws(
    () => parseUpdateShortTermRequest({ status: "ARCHIVED", coverPhotoUrl: URL_B }),
    ValidationError,
  );
});
