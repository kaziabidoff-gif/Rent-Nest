import "dotenv/config";
import {
  PrismaClient,
  UserRole,
  ProviderVerificationStatus,
  ListingType,
  PropertyType,
  ListingStatus,
  DurationUnit,
  PricingUnit,
  ShortTermCategory,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedListingMedia } from "./seed-media";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL is required to run the seed.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const DEMO_USER_ID = "a1000000-0000-4000-8000-000000000001";

const listings = [
  {
    id: "b1000000-0000-4000-8000-000000000001",
    title: "Modern 3-Bedroom Apartment in Bashundhara",
    description:
      "A spacious family apartment with good natural light, a modern kitchen and convenient access to local shops.",
    area: "Bashundhara R/A",
    address: "Near Bashundhara Main Road, Dhaka",
    price: "35000",
    propertyType: PropertyType.APARTMENT,
    listingType: ListingType.LONG_TERM,
    latitude: 23.8163,
    longitude: 90.4244,
    publicLatitude: 23.8151,
    publicLongitude: 90.4255,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqft: "1450",
    floorNumber: 4,
    furnished: true,
    securityDeposit: "70000",
  },
  {
    id: "b1000000-0000-4000-8000-000000000002",
    title: "Family Apartment near Jamuna Future Park",
    description:
      "Comfortable apartment suitable for a family, with nearby shopping and transport facilities.",
    area: "Bashundhara R/A",
    address: "Near Jamuna Future Park, Dhaka",
    price: "42000",
    propertyType: PropertyType.APARTMENT,
    listingType: ListingType.LONG_TERM,
    latitude: 23.8128,
    longitude: 90.427,
    publicLatitude: 23.814,
    publicLongitude: 90.426,
    bedrooms: 3,
    bathrooms: 3,
    floorAreaSqft: "1600",
    floorNumber: 6,
    furnished: false,
    securityDeposit: "84000",
  },
  {
    id: "b1000000-0000-4000-8000-000000000003",
    title: "Affordable 2-Bedroom Flat in Mirpur",
    description:
      "Budget-friendly apartment with two bedrooms and easy access to everyday services.",
    area: "Mirpur 10",
    address: "Near Mirpur 10 Circle, Dhaka",
    price: "18000",
    propertyType: PropertyType.APARTMENT,
    listingType: ListingType.LONG_TERM,
    latitude: 23.8078,
    longitude: 90.3675,
    publicLatitude: 23.8067,
    publicLongitude: 90.3686,
    bedrooms: 2,
    bathrooms: 1,
    floorAreaSqft: "850",
    floorNumber: 3,
    furnished: false,
    securityDeposit: "36000",
  },
  {
    id: "b1000000-0000-4000-8000-000000000004",
    title: "Furnished Apartment in Uttara",
    description: "Ready-to-move-in furnished apartment in a residential neighbourhood.",
    area: "Uttara Sector 7",
    address: "Near Uttara Sector 7, Dhaka",
    price: "32000",
    propertyType: PropertyType.APARTMENT,
    listingType: ListingType.LONG_TERM,
    latitude: 23.877,
    longitude: 90.3784,
    publicLatitude: 23.8759,
    publicLongitude: 90.3795,
    bedrooms: 2,
    bathrooms: 2,
    floorAreaSqft: "1200",
    floorNumber: 5,
    furnished: true,
    securityDeposit: "64000",
  },
  {
    id: "b1000000-0000-4000-8000-000000000005",
    title: "Premium Apartment in Dhanmondi",
    description: "Well-maintained apartment with spacious rooms in a popular residential area.",
    area: "Dhanmondi",
    address: "Near Dhanmondi 27, Dhaka",
    price: "45000",
    propertyType: PropertyType.APARTMENT,
    listingType: ListingType.LONG_TERM,
    latitude: 23.7477,
    longitude: 90.3749,
    publicLatitude: 23.7465,
    publicLongitude: 90.376,
    bedrooms: 3,
    bathrooms: 2,
    floorAreaSqft: "1550",
    floorNumber: 7,
    furnished: true,
    securityDeposit: "90000",
  },
  {
    id: "b1000000-0000-4000-8000-000000000006",
    title: "Private Room in Mohammadpur",
    description: "A comfortable private room suitable for a student or working professional.",
    area: "Mohammadpur",
    address: "Near Mohammadpur Bus Stand, Dhaka",
    price: "9000",
    propertyType: PropertyType.ROOM,
    listingType: ListingType.LONG_TERM,
    latitude: 23.7662,
    longitude: 90.3569,
    publicLatitude: 23.765,
    publicLongitude: 90.358,
    bedrooms: 1,
    bathrooms: 1,
    floorAreaSqft: "350",
    floorNumber: 2,
    furnished: true,
    securityDeposit: "9000",
  },
  {
    id: "b1000000-0000-4000-8000-000000000007",
    title: "Event Space in Gulshan",
    description: "Demo event venue suitable for small gatherings, workshops and private functions.",
    area: "Gulshan 2",
    address: "Near Gulshan 2 Circle, Dhaka",
    price: "15000",
    propertyType: PropertyType.VENUE,
    listingType: ListingType.SHORT_TERM,
    latitude: 23.7937,
    longitude: 90.4067,
    publicLatitude: 23.7925,
    publicLongitude: 90.4078,
    // Module 1: every short-term listing needs a category and pricing unit, capacity > 0 and a
    // maximum duration of at most 2 days (48 hours). Values match the migration's backfill.
    category: ShortTermCategory.PARTY_HALL,
    pricingUnit: PricingUnit.HOUR,
    capacity: 80,
    durationUnit: DurationUnit.HOUR,
    minimumDuration: 2,
    maximumDuration: 12,
  },
  {
    id: "b1000000-0000-4000-8000-000000000008",
    title: "Furnished Short Stay in Banani",
    description:
      "Demo furnished short-stay accommodation with convenient access to restaurants and shopping.",
    area: "Banani",
    address: "Near Banani Road 11, Dhaka",
    price: "5000",
    propertyType: PropertyType.STAY,
    listingType: ListingType.SHORT_TERM,
    latitude: 23.7949,
    longitude: 90.4055,
    publicLatitude: 23.7937,
    publicLongitude: 90.4066,
    category: ShortTermCategory.SHORT_STAY_FLAT,
    pricingUnit: PricingUnit.DAY,
    capacity: 3,
    durationUnit: DurationUnit.NIGHT,
    minimumDuration: 1,
    maximumDuration: 2, // was 30; short-term bookings are capped at 2 days
  },
] as const;

async function main() {
  console.log("Starting Rent & Nest demo seed...");

  // Dedicated seed-only identity. No real Clerk account is required.
  const user = await prisma.user.upsert({
    where: { id: DEMO_USER_ID },
    create: {
      id: DEMO_USER_ID,
      clerkUserId: "seed_rent_nest_demo_provider",
      email: "demo-provider@rentnest.local",
      firstName: "Rent & Nest",
      lastName: "Demo Provider",
      isActive: true,
    },
    update: {
      firstName: "Rent & Nest",
      lastName: "Demo Provider",
      isActive: true,
    },
  });

  await prisma.userRoleAssignment.upsert({
    where: {
      userId_role: {
        userId: user.id,
        role: UserRole.PROVIDER,
      },
    },
    create: {
      userId: user.id,
      role: UserRole.PROVIDER,
    },
    update: {},
  });

  const provider = await prisma.providerProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      businessName: "Rent & Nest Demo Properties",
      verificationStatus: ProviderVerificationStatus.VERIFIED,
      verifiedAt: new Date(),
    },
    update: {
      businessName: "Rent & Nest Demo Properties",
      verificationStatus: ProviderVerificationStatus.VERIFIED,
      verifiedAt: new Date(),
    },
  });

  for (const item of listings) {
    const publishedAt = new Date("2026-12-01T08:00:00.000Z");

    const listing = await prisma.listing.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        providerId: provider.id,
        title: item.title,
        description: item.description,
        listingType: item.listingType,
        propertyType: item.propertyType,
        status: ListingStatus.PUBLISHED,
        address: item.address,
        city: "Dhaka",
        area: item.area,
        latitude: item.latitude,
        longitude: item.longitude,
        publicLatitude: item.publicLatitude,
        publicLongitude: item.publicLongitude,
        price: item.price,
        currency: "BDT",
        publishedAt,
      },
      update: {
        providerId: provider.id,
        title: item.title,
        description: item.description,
        listingType: item.listingType,
        propertyType: item.propertyType,
        status: ListingStatus.PUBLISHED,
        address: item.address,
        city: "Dhaka",
        area: item.area,
        latitude: item.latitude,
        longitude: item.longitude,
        publicLatitude: item.publicLatitude,
        publicLongitude: item.publicLongitude,
        price: item.price,
        currency: "BDT",
        publishedAt,
      },
    });

    if (item.listingType === ListingType.LONG_TERM) {
      await prisma.longTermDetails.upsert({
        where: { listingId: listing.id },
        create: {
          listingId: listing.id,
          bedrooms: item.bedrooms,
          bathrooms: item.bathrooms,
          floorAreaSqft: item.floorAreaSqft,
          floorNumber: item.floorNumber,
          furnished: item.furnished,
          availableFrom: new Date("2026-12-15T00:00:00.000Z"),
          minimumLeaseMonths: 12,
          securityDeposit: item.securityDeposit,
        },
        update: {
          bedrooms: item.bedrooms,
          bathrooms: item.bathrooms,
          floorAreaSqft: item.floorAreaSqft,
          floorNumber: item.floorNumber,
          furnished: item.furnished,
          availableFrom: new Date("2026-12-15T00:00:00.000Z"),
          minimumLeaseMonths: 12,
          securityDeposit: item.securityDeposit,
        },
      });
    } else {
      await prisma.shortTermDetails.upsert({
        where: { listingId: listing.id },
        create: {
          listingId: listing.id,
          category: item.category,
          pricingUnit: item.pricingUnit,
          capacity: item.capacity,
          durationUnit: item.durationUnit,
          minimumDuration: item.minimumDuration,
          maximumDuration: item.maximumDuration,
          instantBooking: false,
        },
        update: {
          category: item.category,
          pricingUnit: item.pricingUnit,
          capacity: item.capacity,
          durationUnit: item.durationUnit,
          minimumDuration: item.minimumDuration,
          maximumDuration: item.maximumDuration,
          instantBooking: false,
        },
      });
      // Without weekly hours the availability engine treats a listing as closed and rejects every booking,
      // so give demo listings default hours (09:00-21:00, every day). Never overwrite hours a host has set.
      if ((await prisma.availabilityRule.count({ where: { listingId: listing.id } })) === 0) {
        await prisma.availabilityRule.createMany({
          data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
            listingId: listing.id,
            dayOfWeek,
            startTime: new Date("1970-01-01T09:00:00.000Z"),
            endTime: new Date("1970-01-01T21:00:00.000Z"),
          })),
        });
      }
    }

    console.log(`Seeded: ${item.title}`);
  }

  console.log(`\nDemo seed complete: ${listings.length} listings.`);

  // Module 1: one idempotent cover photo per seeded SHORT-TERM listing only (ListingMedia,
  // storageKey seed/<listingId>/cover.jpg). Long-term listings are never given seed photos.
  const photos = await seedListingMedia(prisma);
  console.log(`Short-term listing photos: ${photos.seeded} seeded, ${photos.skipped} skipped.`);
}

main()
  .catch((error) => {
    console.error("Demo seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
