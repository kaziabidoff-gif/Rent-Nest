/**
 * Adds made-up places around the launch neighbourhoods, so the map has something to show.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch pnpm exec tsx scripts/seed-samples.mts
 * Every host, place and price is invented. Safe to run again: it skips titles that already exist.
 */
const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname;
if (!["localhost", "127.0.0.1"].includes(host)) throw new Error("Use a database on localhost.");

const { prisma } = await import("../src/core/db");
const { availabilityService } = await import("../src/modules/availability/service");
const { createShortTermListing } = await import("../src/modules/listings/provider-service");
const { parseCreateShortTermRequest } =
  await import("../src/modules/listings/short-term/short-term-validation");
const { createExperience } = await import("../src/modules/listings/experience/experience-service");
const { parseCreateExperienceRequest } =
  await import("../src/modules/listings/experience/experience-validation");

type Place = { title: string; area: string; at: [number, number]; price: number };
type SampleExperience = Place & {
  category: string;
  minutes: number;
  guests: number;
  days: number[];
  start: number;
};
type SampleSpace = Place & { category: string; capacity: number };

const SAMPLE = "Sample listing for the prototype. The host, the place and the price are invented.";
const EXPERIENCES: SampleExperience[] = [
  {
    title: "Bakarkhani and biryani walk",
    area: "Old Dhaka",
    at: [23.7189, 90.4043],
    price: 850,
    category: "FOOD",
    minutes: 150,
    guests: 10,
    days: [5, 6],
    start: 960,
  },
  {
    title: "Shankhari Bazar shell carving hour",
    area: "Old Dhaka",
    at: [23.7101, 90.4098],
    price: 600,
    category: "CRAFT",
    minutes: 90,
    guests: 6,
    days: [4, 6],
    start: 660,
  },
  {
    title: "Sunrise row boat on the Buriganga",
    area: "Old Dhaka",
    at: [23.7065, 90.4072],
    price: 700,
    category: "WATER",
    minutes: 120,
    guests: 8,
    days: [5, 6],
    start: 360,
  },
  {
    title: "Rickshaw paint class",
    area: "Dhanmondi",
    at: [23.7472, 90.3742],
    price: 1100,
    category: "CRAFT",
    minutes: 120,
    guests: 8,
    days: [5, 6, 0],
    start: 900,
  },
  {
    title: "Evening songs on the rooftop",
    area: "Dhanmondi",
    at: [23.7521, 90.3789],
    price: 500,
    category: "CULTURE",
    minutes: 120,
    guests: 20,
    days: [4, 5],
    start: 1080,
  },
  {
    title: "Cook a home-style hilsa lunch",
    area: "Banani",
    at: [23.7935, 90.4043],
    price: 1500,
    category: "FOOD",
    minutes: 180,
    guests: 6,
    days: [5, 6],
    start: 660,
  },
  {
    title: "Lakeside morning yoga",
    area: "Gulshan",
    at: [23.7969, 90.4148],
    price: 400,
    category: "WELLNESS",
    minutes: 60,
    guests: 12,
    days: [0, 2, 5],
    start: 420,
  },
];
const SPACES: SampleSpace[] = [
  {
    title: "Quiet flat near Dhanmondi Lake",
    area: "Dhanmondi",
    at: [23.7455, 90.377],
    price: 3200,
    category: "SHORT_STAY_FLAT",
    capacity: 3,
  },
  {
    title: "Family guest floor in Old Dhaka",
    area: "Old Dhaka",
    at: [23.7205, 90.4001],
    price: 2200,
    category: "SHORT_STAY_FLAT",
    capacity: 4,
  },
  {
    title: "Garden room in Gulshan",
    area: "Gulshan",
    at: [23.7902, 90.4169],
    price: 4500,
    category: "SHORT_STAY_FLAT",
    capacity: 2,
  },
  {
    title: "Five-a-side turf, Dhanmondi",
    area: "Dhanmondi",
    at: [23.7399, 90.3712],
    price: 2000,
    category: "SPORTS_TURF",
    capacity: 14,
  },
  {
    title: "Board game loft",
    area: "Banani",
    at: [23.795, 90.4066],
    price: 600,
    category: "GAMING_ZONE",
    capacity: 10,
  },
  {
    title: "Courtyard dining room",
    area: "Old Dhaka",
    at: [23.7142, 90.412],
    price: 1800,
    category: "PRIVATE_DINING",
    capacity: 16,
  },
];

const clerkUserId = "sample_host";
const user = await prisma.user.upsert({
  where: { clerkUserId },
  update: {},
  create: {
    clerkUserId,
    email: "sample-host@example.test",
    firstName: "Sample",
    lastName: "Host",
    roles: { create: { role: "PROVIDER" } },
  },
});
const profile = await prisma.providerProfile.upsert({
  where: { userId: user.id },
  update: {},
  create: { userId: user.id, verificationStatus: "VERIFIED", businessName: "Sample Host" },
});
const owner = { id: user.id, roles: ["PROVIDER" as const], providerProfile: profile };

let added = 0;
/** Saves the listing the way the host form does, then publishes it in place of the admin review. */
async function add(
  place: Place,
  create: () => Promise<{ id: string }>,
  hours: Array<{ dayOfWeek: number; windows: Array<{ start: number; end: number }> }>,
) {
  if (
    await prisma.listing.findFirst({
      where: { title: place.title, providerId: profile.id },
      select: { id: true },
    })
  )
    return;
  const { id } = await create();
  await availabilityService.setWeeklyHours(owner, id, hours);
  await prisma.listing.update({
    where: { id },
    data: { status: "PUBLISHED", publishedAt: new Date() },
  });
  added += 1;
}
const common = (place: Place) => ({
  title: place.title,
  description: SAMPLE,
  address: `Sample road, ${place.area}`,
  city: "Dhaka",
  area: place.area,
  latitude: place.at[0],
  longitude: place.at[1],
  price: String(place.price),
  status: "DRAFT",
});

try {
  for (const item of EXPERIENCES) {
    await add(
      item,
      () => {
        const { experience, status, coverPhotoUrl } = parseCreateExperienceRequest({
          ...common(item),
          category: item.category,
          durationMinutes: item.minutes,
          maxGuests: item.guests,
          languages: ["Bangla", "English"],
          hostStory:
            "Sample host for the prototype. This person is invented and nobody is waiting for you.",
          included: ["Everything needed for the activity"],
          notIncluded: ["Transport"],
          whatToBring: [],
          restrictions: [],
          itinerary: [{ title: "The whole activity", minutes: item.minutes, text: "" }],
          meetingPoint: "Sample meeting point",
          coverPhotoUrl: null,
        });
        return createExperience(clerkUserId, experience, status, coverPhotoUrl);
      },
      item.days.map((dayOfWeek) => ({
        dayOfWeek,
        windows: [{ start: item.start, end: item.start + item.minutes }],
      })),
    );
  }
  for (const item of SPACES) {
    const nightly = item.category === "SHORT_STAY_FLAT";
    await add(
      item,
      () => {
        const parsed = parseCreateShortTermRequest({
          ...common(item),
          category: item.category,
          capacity: item.capacity,
          pricingUnit: nightly ? "DAY" : "HOUR",
          durationUnit: nightly ? "NIGHT" : "HOUR",
          sessionDurationMinutes: null,
          minimumDuration: 1,
          maximumDuration: nightly ? 2 : 6,
          checkInTime: nightly ? "14:00" : null,
          checkOutTime: nightly ? "11:00" : null,
          rules: [],
          cancellationPolicy: null,
          extraCharges: [],
          amenityIds: [],
          coverPhotoUrl: null,
        });
        return createShortTermListing(
          clerkUserId,
          parsed.listing,
          parsed.status,
          parsed.coverPhotoUrl,
        );
      },
      [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        windows: [{ start: 600, end: 1320 }],
      })),
    );
  }
  console.log(`${added} sample places added.`);
} finally {
  await prisma.$disconnect();
}
