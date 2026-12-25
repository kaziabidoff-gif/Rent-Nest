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

  /** Average of the published reviews of each listing on this page. Listings without one are left out. */
  async function ratingsFor(listingIds: string[]) {
    if (!listingIds.length) return new Map<string, { average: number; count: number }>();
    const rows = await database.review.groupBy({
      by: ["listingId"],
      where: {
        listingId: { in: listingIds },
        isVisible: true,
        moderationStatus: "PUBLISHED",
        deletedAt: null,
      },
      _avg: { rating: true },
      _count: { _all: true },
    });
    return new Map(
      rows.map((row) => [row.listingId, { average: row._avg.rating ?? 0, count: row._count._all }]),
    );
  }

  /** The next open time of each experience on this page. Other listings have none. */
  async function nextSessionsFor(listingIds: string[]) {
    if (!listingIds.length) return new Map<string, Date | null>();
    const rows = await database.experienceSession.groupBy({
      by: ["listingId"],
      where: { listingId: { in: listingIds }, cancelledAt: null, startAt: { gt: new Date() } },
      _min: { startAt: true },
    });
    return new Map(rows.map((row) => [row.listingId, row._min.startAt]));
  }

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
      const ids = listings.map((listing) => listing.id);
      const [ratings, nextSessions] = await Promise.all([ratingsFor(ids), nextSessionsFor(ids)]);
      return {
        data: await Promise.all(
          listings.map(async (listing) => ({
            ...(await presentListing(listing)),
            rating: ratings.get(listing.id) ?? null,
            nextSessionAt: nextSessions.get(listing.id)?.toISOString() ?? null,
          })),
        ),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    },
  };
}
