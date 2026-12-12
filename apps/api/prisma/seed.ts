import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedListingMedia } from "./seed-media";

/**
 * Module 1 seed: adds demo cover photos (ListingMedia) to the seeded listings.
 * It creates no listings; any seeded listing that does not exist is skipped.
 * Run with `pnpm --filter @rent-nest/api db:seed`. Safe to run more than once.
 */
const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL is required to run the seed.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  console.log("Seeding demo listing photos...");
  const { seeded, skipped } = await seedListingMedia(prisma);
  console.log(`\nListing photos: ${seeded} seeded, ${skipped} skipped.`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
