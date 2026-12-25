import { ListingType, MediaType, type PrismaClient } from "@prisma/client";

/**
 * Module 1 demo cover photos, for the seeded SHORT-TERM listings only (Event Space in Gulshan and
 * Furnished Short Stay in Banani). Long-term rental listings belong to the long-term listings module
 * and are never touched here. Stored as ordinary `ListingMedia` rows: mediaType IMAGE,
 * isPrimary true, displayOrder 0, storageKey `seed/<listingId>/cover.jpg`.
 *
 * Photos are from Unsplash (free to use under the Unsplash License) and are hot-linked from
 * images.unsplash.com, as Unsplash asks. Each URL was checked to return an image (HTTP 200,
 * image/jpeg) and viewed to confirm it matches its listing, on 2026-12-13.
 */
const unsplash = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1600&q=80`;

export const SEED_LISTING_PHOTOS: ReadonlyArray<{
  listingId: string;
  label: string;
  fileUrl: string;
}> = [
  {
    listingId: "b1000000-0000-4000-8000-000000000007",
    label: "Event Space (banquet hall set for an event)",
    fileUrl: unsplash("1519167758481-83f550bb49b3"),
  },
  {
    listingId: "b1000000-0000-4000-8000-000000000008",
    label: "Furnished Short Stay (hotel-style bedroom)",
    fileUrl: unsplash("1631049307264-da0ec9d70304"),
  },
];

export function seedStorageKey(listingId: string): string {
  return `seed/${listingId}/cover.jpg`;
}

/**
 * Idempotent: upserts one cover photo per seeded short-term listing by its unique storageKey, so running the
 * seed again changes nothing. Listings that do not exist, or are not SHORT_TERM, are skipped. If a provider has already set
 * a different cover (for example an R2 upload), that cover is kept and the demo photo is added
 * after it instead of taking over.
 */
export async function seedListingMedia(
  prisma: PrismaClient,
): Promise<{ seeded: number; skipped: number }> {
  let seeded = 0;
  let skipped = 0;
  for (const photo of SEED_LISTING_PHOTOS) {
    const listing = await prisma.listing.findUnique({
      where: { id: photo.listingId },
      select: { listingType: true },
    });
    if (!listing) {
      console.log(`Skipped photo (listing not found): ${photo.label}`);
      skipped += 1;
      continue;
    }
    // Safety net: Module 1 only seeds short-term listings, even if this list is edited by mistake.
    if (listing.listingType !== ListingType.SHORT_TERM) {
      console.log(`Skipped photo (not a short-term listing): ${photo.label}`);
      skipped += 1;
      continue;
    }
    const storageKey = seedStorageKey(photo.listingId);
    await prisma.$transaction(async (tx) => {
      const others = await tx.listingMedia.findMany({
        where: { listingId: photo.listingId, storageKey: { not: storageKey } },
        select: { isPrimary: true, displayOrder: true },
      });
      const otherCover = others.some((row) => row.isPrimary);
      const position = otherCover ? Math.max(...others.map((row) => row.displayOrder)) + 1 : 0;
      await tx.listingMedia.upsert({
        where: { storageKey },
        create: {
          listingId: photo.listingId,
          storageKey,
          fileUrl: photo.fileUrl,
          mediaType: MediaType.IMAGE,
          isPrimary: !otherCover,
          displayOrder: position,
        },
        update: {
          fileUrl: photo.fileUrl,
          mediaType: MediaType.IMAGE,
          isPrimary: !otherCover,
          displayOrder: position,
        },
      });
    });
    console.log(`Seeded photo: ${photo.label}`);
    seeded += 1;
  }
  return { seeded, skipped };
}
