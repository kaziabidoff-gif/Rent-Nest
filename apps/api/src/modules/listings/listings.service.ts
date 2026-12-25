import { ListingStatus } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../../core/errors";
import { isUuid } from "../../core/uuid";
import { listingInclude } from "./listings.serializers";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage, type MediaStorage } from "../media/media.storage";

/** Reads that every listing type shares. */
export function createListingsService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  const { presentListing } = createMediaPresenter(storage);

  return {
    async getPublishedListing(id: string) {
      // IDs are UUID columns; a malformed ID can never match, so answer 404 instead of letting Prisma throw.
      if (!isUuid(id))
        throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      const listing = await database.listing.findFirst({
        where: { id, status: ListingStatus.PUBLISHED },
        include: listingInclude,
      });
      if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      return presentListing(listing);
    },
  };
}
