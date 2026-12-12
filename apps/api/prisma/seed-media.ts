import { MediaType, type PrismaClient } from "@prisma/client";

/**
 * Demo cover photos for the seeded listings (b1000000-…-0001 to …-0008), stored as ordinary
 * `ListingMedia` rows: mediaType IMAGE, isPrimary true, displayOrder 0, storageKey
 * `seed/<listingId>/cover.jpg`.
 *
 * Photos are from Unsplash (free to use under the Unsplash License) and are hot-linked from
 * images.unsplash.com, as Unsplash asks. Each URL was checked to return an image (HTTP 200,
 * image/jpeg) and viewed to confirm it matches its listing, on 2026-12-13.
 */
const unsplash = (photoId: string) => `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1600&q=80`;

export const SEED_LISTING_PHOTOS: ReadonlyArray<{ listingId: string; label: string; fileUrl: string }> = [
  { listingId: "b1000000-0000-4000-8000-000000000001", label: "Modern 3-Bedroom Apartment (modern open-plan living room)", fileUrl: unsplash("1600607687939-ce8a6c25118c") },
  { listingId: "b1000000-0000-4000-8000-000000000002", label: "Family Apartment (bright family living room)", fileUrl: unsplash("1554995207-c18c203602cb") },
  { listingId: "b1000000-0000-4000-8000-000000000003", label: "Affordable 2-Bedroom Flat (simple flat living room)", fileUrl: unsplash("1493809842364-78817add7ffb") },
  { listingId: "b1000000-0000-4000-8000-000000000004", label: "Furnished Apartment (furnished apartment with kitchen)", fileUrl: unsplash("1522708323590-d24dbb6b0267") },
  { listingId: "b1000000-0000-4000-8000-000000000005", label: "Premium Apartment (premium living room with views)", fileUrl: unsplash("1560448204-e02f11c3d0e2") },
  { listingId: "b1000000-0000-4000-8000-000000000006", label: "Private Room (cosy studio room)", fileUrl: unsplash("1502672260266-1c1ef2d93688") },
  { listingId: "b1000000-0000-4000-8000-000000000007", label: "Event Space (banquet hall set for an event)", fileUrl: unsplash("1519167758481-83f550bb49b3") },
  { listingId: "b1000000-0000-4000-8000-000000000008", label: "Furnished Short Stay (hotel-style bedroom)", fileUrl: unsplash("1631049307264-da0ec9d70304") },
];

export function seedStorageKey(listingId: string): string {
  return `seed/${listingId}/cover.jpg`;
}

/**
 * Idempotent: upserts one cover photo per seeded listing by its unique storageKey, so running the
 * seed again changes nothing. Listings that do not exist are skipped. If a provider has already set
 * a different cover (for example an R2 upload), that cover is kept and the demo photo is added
 * after it instead of taking over.
 */
export async function seedListingMedia(prisma: PrismaClient): Promise<{ seeded: number; skipped: number }> {
  let seeded = 0;
  let skipped = 0;
  for (const photo of SEED_LISTING_PHOTOS) {
    const listing = await prisma.listing.findUnique({ where: { id: photo.listingId }, select: { id: true } });
    if (!listing) {
      console.log(`Skipped photo (listing not found): ${photo.label}`);
      skipped += 1;
      continue;
    }
    const storageKey = seedStorageKey(photo.listingId);
    await prisma.$transaction(async (tx) => {
      const others = await tx.listingMedia.findMany({ where: { listingId: photo.listingId, storageKey: { not: storageKey } }, select: { isPrimary: true, displayOrder: true } });
      const otherCover = others.some((row) => row.isPrimary);
      const position = otherCover ? Math.max(...others.map((row) => row.displayOrder)) + 1 : 0;
      await tx.listingMedia.upsert({
        where: { storageKey },
        create: { listingId: photo.listingId, storageKey, fileUrl: photo.fileUrl, mediaType: MediaType.IMAGE, isPrimary: !otherCover, displayOrder: position },
        update: { fileUrl: photo.fileUrl, mediaType: MediaType.IMAGE, isPrimary: !otherCover, displayOrder: position },
      });
    });
    console.log(`Seeded photo: ${photo.label}`);
    seeded += 1;
  }
  return { seeded, skipped };
}
