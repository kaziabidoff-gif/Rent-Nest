import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../../core/errors";
import { listingInclude } from "../listings/listings.serializers";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { ListingSearchError, parseListingSearch } from "./search.service";

export function createPublishedListingsService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  const { presentListing } = createMediaPresenter(storage);

  return {
    /** Unified search (Module 2): filters, allow-listed sorting and page/limit pagination. */
    async listPublishedListings(query: Record<string, unknown>) {
      let search;
      try {
        search = parseListingSearch(query);
      } catch (error) {
        if (error instanceof ListingSearchError)
          throw new ListingServiceError(400, error.code, error.message, error.details);
        throw error;
      }
      const { where, orderBy, skip, limit, page } = search;
      const [total, listings] = await Promise.all([
        database.listing.count({ where }),
        database.listing.findMany({ where, include: listingInclude, orderBy, skip, take: limit }),
      ]);
      return {
        data: await Promise.all(listings.map((listing) => presentListing(listing))),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    },
  };
}
