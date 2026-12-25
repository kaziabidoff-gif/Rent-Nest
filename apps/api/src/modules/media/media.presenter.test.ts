import test from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";
import type { MediaStorage } from "./media.storage";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const LISTING_ID = "b1000000-0000-4000-8000-000000000007";

function storage(privateBucket: boolean): MediaStorage {
  return {
    isConfigured: () => true,
    publicUrlFor: (key) => (privateBucket ? null : `https://pub.test/${key}`),
    createPresignedDownloadUrl: async (key) => `https://private.test/${key}?signed`,
  } as MediaStorage;
}

function listingRow() {
  return {
    id: LISTING_ID,
    providerId: "provider-1",
    title: "Flat",
    description: "Demo",
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
    status: "PUBLISHED",
    address: "Road 1",
    city: "Dhaka",
    area: "Gulshan",
    latitude: null,
    longitude: null,
    publicLatitude: null,
    publicLongitude: null,
    price: { toString: () => "18000.00" },
    currency: "BDT",
    publishedAt: new Date(),
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    longTermDetails: null,
    shortTermDetails: null,
    extraCharges: [],
    amenities: [],
    media: [
      {
        id: "m1",
        listingId: LISTING_ID,
        storageKey: "listings/x/a.jpg",
        fileUrl: null,
        mediaType: "IMAGE",
        isPrimary: true,
        displayOrder: 0,
        createdAt: new Date(),
      },
    ],
  };
}

function database() {
  return {
    favorite: {
      findMany: async () => [
        {
          id: "f1",
          userId: "u1",
          listingId: LISTING_ID,
          createdAt: new Date(),
          listing: listingRow(),
        },
      ],
    },
  } as unknown as PrismaClient;
}

test("favourites sign private-bucket media URLs", async () => {
  const { createFavouritesService } = await import("../favourites/favourites.service");
  const [saved] = await createFavouritesService(database(), storage(true)).list("u1");
  assert.equal(saved?.listing.media[0]?.fileUrl, "https://private.test/listings/x/a.jpg?signed");
  assert.equal("storageKey" in (saved?.listing.media[0] ?? {}), false);
});

test("public buckets keep the stored media URL", async () => {
  const { createMediaPresenter } = await import("./media.presenter");
  const row = listingRow();
  row.media[0]!.fileUrl = "https://pub.test/listings/x/a.jpg" as never;
  const presented = await createMediaPresenter(storage(false)).presentListing(row as never);
  assert.equal(presented.media[0]?.fileUrl, "https://pub.test/listings/x/a.jpg");
});

test("externally hosted covers keep their stored URL even with a private bucket", async () => {
  const { createMediaPresenter } = await import("./media.presenter");
  const row = listingRow();
  Object.assign(row.media[0]!, {
    storageKey: "seed/x/cover.jpg",
    fileUrl: "https://images.example.com/cover.jpg",
  });
  const presented = await createMediaPresenter(storage(true)).presentListing(row as never);
  assert.equal(presented.media[0]?.fileUrl, "https://images.example.com/cover.jpg");
});
