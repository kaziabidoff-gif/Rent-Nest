/**
 * Takes an experience from draft to its public page data against a real PostgreSQL database.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch pnpm exec tsx scripts/verify-experiences.mts
 * It writes rows and leaves them there, so it refuses any database that is not on this machine.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname;
if (!["localhost", "127.0.0.1"].includes(host))
  throw new Error("Use a throwaway database on localhost.");

const { prisma } = await import("../src/core/db");
const { createAdminService } = await import("../src/modules/admin/admin.service");
const { availabilityService } = await import("../src/modules/availability/availability.service");
const { createExperience, updateExperience } =
  await import("../src/modules/experiences/experiences.service");
const { parseCreateExperienceRequest, parseUpdateExperienceRequest } =
  await import("../src/modules/experiences/experiences.validation");
const { createListingsService } = await import("../src/modules/listings/listings.service");
const { createPublishedListingsService } =
  await import("../src/modules/search/search.published-listings");
type BookingUser = import("../src/modules/auth/auth.require-user").BookingUser;

const run = randomUUID().slice(0, 8);
let passed = 0;
async function check(name: string, body: () => Promise<void>) {
  await body();
  passed += 1;
  console.log(`ok - ${name}`);
}
const refused = (code: string) => (error: unknown) => (error as { code?: string }).code === code;

const clerkId = `verify_exp_${run}`;
const hostRow = await prisma.user.create({
  data: {
    clerkUserId: clerkId,
    email: `exp-${run}@example.test`,
    firstName: "Verify",
    roles: { create: { role: "PROVIDER" } },
  },
});
const profile = await prisma.providerProfile.create({
  data: { userId: hostRow.id, verificationStatus: "VERIFIED", businessName: "Verify Host" },
});
const stranger = await prisma.user.create({
  data: { clerkUserId: `${clerkId}_other`, email: `other-${run}@example.test`, firstName: "Other" },
});
const admin = await prisma.user.create({
  data: {
    clerkUserId: `${clerkId}_admin`,
    email: `admin-${run}@example.test`,
    firstName: "Admin",
    roles: { create: { role: "ADMIN" } },
  },
});
const hostUser: BookingUser = { id: hostRow.id, roles: ["PROVIDER"], providerProfile: profile };
const admins = createAdminService();
const listings = createListingsService();
const search = createPublishedListingsService();

const body = {
  title: `Old Dhaka food walk ${run}`,
  description:
    "Taste eight dishes in the oldest food street in the city, with someone who grew up on it.",
  address: "Shop 4, Nazira Bazar Road",
  city: "Dhaka",
  area: "Old Dhaka",
  latitude: 23.7189,
  longitude: 90.4043,
  price: "1200",
  category: "FOOD",
  durationMinutes: 120,
  maxGuests: 8,
  hostStory:
    "I have cooked and eaten on this street for thirty years, and I know every stall owner by name.",
  languages: ["Bangla", "English"],
  included: ["All tastings", "Bottled water"],
  notIncluded: ["Transport"],
  whatToBring: ["Comfortable shoes"],
  restrictions: ["Some dishes contain nuts"],
  itinerary: [
    { title: "Meet and tea", minutes: 20, text: "A short history of the street over tea." },
    { title: "Tasting walk", minutes: 90, text: "Eight stops, from bakarkhani to biryani." },
    { title: "Dessert", minutes: 10, text: "" },
  ],
  meetingPoint: "Blue gate beside the tea stall",
  coverPhotoUrl: "https://images.unsplash.com/photo-1504674900247-0877df9cc836",
  status: "DRAFT",
};
let id = "";

try {
  await check("a host saves a draft, and the public cannot open it", async () => {
    const { experience, status, coverPhotoUrl } = parseCreateExperienceRequest(body);
    const created = await createExperience(clerkId, experience, status, coverPhotoUrl);
    id = created.id;
    assert.equal(created.status, "DRAFT");
    assert.equal(created.experienceDetails?.meetingPoint, body.meetingPoint);
    await assert.rejects(listings.getPublishedListing(id), refused("LISTING_NOT_FOUND"));
  });
  await check("someone else cannot edit it", async () => {
    await assert.rejects(
      updateExperience(stranger.clerkUserId, id, parseUpdateExperienceRequest({ price: "1" })),
      refused("LISTING_NOT_FOUND"),
    );
  });
  await check("the host sets repeating weekly slots and submits it", async () => {
    await availabilityService.setWeeklyHours(hostUser, id, [
      { dayOfWeek: 5, windows: [{ start: 960, end: 1200 }] },
    ]);
    assert.equal(
      (
        await updateExperience(
          clerkId,
          id,
          parseUpdateExperienceRequest({ maxGuests: 10, status: "PENDING_REVIEW" }),
        )
      ).status,
      "PENDING_REVIEW",
    );
  });
  await check("an admin sees every detail, rejects it, and the host resubmits", async () => {
    const shown = await admins.getListing(id);
    assert.equal(shown.listing.experienceDetails?.meetingPoint, body.meetingPoint);
    assert.equal(
      (
        await admins.decideListing(admin.id, id, {
          decision: "REJECTED",
          reason: "Add the price of drinks.",
        })
      ).status,
      "REJECTED",
    );
    assert.equal(
      (
        await updateExperience(
          clerkId,
          id,
          parseUpdateExperienceRequest({
            notIncluded: ["Transport", "Soft drinks"],
            status: "PENDING_REVIEW",
          }),
        )
      ).status,
      "PENDING_REVIEW",
    );
    assert.equal(
      (await admins.decideListing(admin.id, id, { decision: "APPROVED", reason: null })).status,
      "PUBLISHED",
    );
  });
  await check(
    "the public page has the details but not the meeting point, and has an approximate pin",
    async () => {
      const shown = await listings.getPublishedListing(id);
      assert.equal(shown.experienceDetails?.maxGuests, 10);
      assert.deepEqual(shown.experienceDetails?.itinerary, body.itinerary);
      assert.equal(
        JSON.stringify(shown).includes("Nazira Bazar Road") ||
          JSON.stringify(shown).includes("Blue gate"),
        false,
      );
      assert.ok(Math.abs(shown.publicLatitude! - body.latitude) <= 0.002);
    },
  );
  await check("search finds it by type", async () => {
    const found = await search.listPublishedListings({ type: "EXPERIENCE", q: run });
    assert.deepEqual(
      found.data.map((listing) => listing.id),
      [id],
    );
  });
  await check(
    "Friday 4 pm to 8 pm gives two 2-hour sessions, and other days are closed",
    async () => {
      const friday = new Date(Date.now() + 7 * 86_400_000);
      while (friday.getUTCDay() !== 5) friday.setUTCDate(friday.getUTCDate() + 1);
      const { slots, fixedSession } = await availabilityService.getSlots(
        id,
        friday.toISOString().slice(0, 10),
      );
      assert.equal(fixedSession, true);
      assert.deepEqual(
        slots.map((slot) => [new Date(slot.startAt).getUTCHours() + 6, slot.status]),
        [
          [16, "AVAILABLE"],
          [18, "AVAILABLE"],
        ],
      );
      friday.setUTCDate(friday.getUTCDate() + 1);
      assert.equal(
        (await availabilityService.getSlots(id, friday.toISOString().slice(0, 10))).slots.length,
        0,
      );
    },
  );
  await check(
    "editing a live experience sends it back for review; approving restores it",
    async () => {
      assert.equal(
        (await updateExperience(clerkId, id, parseUpdateExperienceRequest({ price: "1300" })))
          .status,
        "PENDING_REVIEW",
      );
      await assert.rejects(listings.getPublishedListing(id), refused("LISTING_NOT_FOUND"));
      await admins.decideListing(admin.id, id, { decision: "APPROVED", reason: null });
      assert.equal((await listings.getPublishedListing(id)).price, 1300);
    },
  );
  console.log(`\n${passed} checks passed. Experience: ${id}`);
} finally {
  await prisma.$disconnect();
}
