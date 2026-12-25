import { ListingStatus, Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { isUuid } from "../../core/uuid";
import { ListingServiceError } from "../listings/errors";
import { listingInclude } from "../listings/serializers";
import { createMediaPresenter } from "../listings/media/media-presenter";
import { r2Storage, type MediaStorage } from "../listings/media/r2-storage";

/** Maximum favourites returned by GET /favourites (no pagination yet). */
export const MAX_FAVOURITES_RETURNED = 200;

/**
 * Saved listings ("favourites") for a signed-in user (Module 2).
 *
 * - The user ID always comes from the verified Clerk session, never from the request, so a user
 *   can only read or change their own favourites.
 * - Any signed-in user may save listings for now (approved 2026-12-12); roles are not checked.
 * - Only PUBLISHED listings can be saved, and only PUBLISHED listings are returned. A saved row is
 *   kept if its listing is later unpublished, so it reappears when the listing is republished.
 */
export function createFavouritesService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  const { presentListing } = createMediaPresenter(storage);

  function notFound(): never {
    throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
  }

  return {
    async list(userId: string) {
      const favourites = await database.favorite.findMany({
        where: { userId, listing: { status: ListingStatus.PUBLISHED } },
        include: { listing: { include: listingInclude } },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: MAX_FAVOURITES_RETURNED,
      });
      return Promise.all(
        favourites.map(async (favourite) => ({
          listingId: favourite.listingId,
          savedAt: favourite.createdAt,
          listing: await presentListing(favourite.listing),
        })),
      );
    },

    /** Idempotent: `created` is false when the listing was already saved. */
    async add(userId: string, listingId: string) {
      if (!isUuid(listingId)) notFound();
      const listing = await database.listing.findFirst({
        where: { id: listingId, status: ListingStatus.PUBLISHED },
        select: { id: true },
      });
      if (!listing) notFound();

      const existing = await database.favorite.findUnique({
        where: { userId_listingId: { userId, listingId } },
      });
      if (existing)
        return {
          created: false,
          favourite: { listingId, savedAt: existing.createdAt, saved: true },
        };
      try {
        const created = await database.favorite.create({ data: { userId, listingId } });
        return { created: true, favourite: { listingId, savedAt: created.createdAt, saved: true } };
      } catch (error) {
        // A concurrent request saved it first; the unique (user_id, listing_id) index makes this safe.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const saved = await database.favorite.findUnique({
            where: { userId_listingId: { userId, listingId } },
          });
          return {
            created: false,
            favourite: { listingId, savedAt: saved?.createdAt ?? new Date(), saved: true },
          };
        }
        throw error;
      }
    },

    /** Idempotent: removing a listing that is not saved still succeeds. */
    async remove(userId: string, listingId: string) {
      if (!isUuid(listingId)) notFound();
      await database.favorite.deleteMany({ where: { userId, listingId } });
      return { listingId, saved: false };
    },
  };
}
