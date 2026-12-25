import { ListingStatus, ListingType } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../../core/errors";
import { isUuid } from "../../core/uuid";
import { approximateCoordinates } from "../listings/listings.coordinates";
import { requireProvider } from "../listings/listings.provider";
import { listingInclude } from "../listings/listings.serializers";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { validateLongTermListingInput } from "./long-term.validation";

export function createLongTermService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  const { presentListing } = createMediaPresenter(storage);

  return {
    async getMyListings(clerkUserId: string) {
      const provider = await requireProvider(database, clerkUserId);
      const listings = await database.listing.findMany({
        where: { providerId: provider.id, listingType: ListingType.LONG_TERM, archivedAt: null },
        include: listingInclude,
        orderBy: { updatedAt: "desc" },
      });
      return Promise.all(listings.map((listing) => presentListing(listing, true)));
    },

    async createLongTermListing(clerkUserId: string, body: unknown) {
      const provider = await requireProvider(database, clerkUserId);
      const result = validateLongTermListingInput(body);
      if (!result.data)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "Please correct the highlighted fields.",
          result.errors,
        );
      const input = result.data;
      const publicCoordinates = approximateCoordinates(input.latitude, input.longitude);
      const listing = await database.$transaction((tx) =>
        tx.listing.create({
          data: {
            providerId: provider.id,
            title: input.title,
            description: input.description,
            listingType: ListingType.LONG_TERM,
            propertyType: input.propertyType,
            status: ListingStatus.DRAFT,
            publishedAt: null,
            address: input.address,
            city: input.city,
            area: input.area,
            latitude: input.latitude,
            longitude: input.longitude,
            ...publicCoordinates,
            price: input.price,
            currency: "BDT",
            longTermDetails: {
              create: {
                bedrooms: input.bedrooms,
                bathrooms: input.bathrooms,
                floorAreaSqft: input.floorAreaSqft,
                furnished: input.furnished,
                availableFrom: input.availableFrom,
                floorNumber: input.floorNumber,
                minimumLeaseMonths: input.minimumLeaseMonths,
                securityDeposit: input.securityDeposit,
              },
            },
          },
          include: listingInclude,
        }),
      );
      return presentListing(listing, true);
    },

    async updateLongTermListing(clerkUserId: string, id: string, body: unknown) {
      const provider = await requireProvider(database, clerkUserId);
      const existing = await database.listing.findUnique({ where: { id } });
      if (!existing || existing.listingType !== ListingType.LONG_TERM)
        throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      if (existing.providerId !== provider.id)
        throw new ListingServiceError(403, "FORBIDDEN", "You do not own this listing.");
      if (
        existing.archivedAt ||
        (existing.status !== ListingStatus.DRAFT && existing.status !== ListingStatus.REJECTED)
      )
        throw new ListingServiceError(
          409,
          "LISTING_NOT_EDITABLE",
          "Only draft or rejected listings can be edited.",
        );
      const result = validateLongTermListingInput(body);
      if (!result.data)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "Please correct the highlighted fields.",
          result.errors,
        );
      const input = result.data;
      const previousLatitude = existing.latitude === null ? null : Number(existing.latitude);
      const previousLongitude = existing.longitude === null ? null : Number(existing.longitude);
      const locationChanged =
        previousLatitude !== input.latitude || previousLongitude !== input.longitude;
      const publicCoordinates =
        !locationChanged && existing.publicLatitude !== null && existing.publicLongitude !== null
          ? {
              publicLatitude: Number(existing.publicLatitude),
              publicLongitude: Number(existing.publicLongitude),
            }
          : approximateCoordinates(input.latitude, input.longitude);
      const listing = await database.$transaction(async (tx) => {
        await tx.listing.update({
          where: { id },
          data: {
            title: input.title,
            description: input.description,
            propertyType: input.propertyType,
            address: input.address,
            city: input.city,
            area: input.area,
            latitude: input.latitude,
            longitude: input.longitude,
            ...publicCoordinates,
            price: input.price,
            currency: "BDT",
            listingType: ListingType.LONG_TERM,
            publishedAt: null,
          },
        });
        await tx.longTermDetails.upsert({
          where: { listingId: id },
          create: {
            listingId: id,
            bedrooms: input.bedrooms,
            bathrooms: input.bathrooms,
            floorAreaSqft: input.floorAreaSqft,
            furnished: input.furnished,
            availableFrom: input.availableFrom,
            floorNumber: input.floorNumber,
            minimumLeaseMonths: input.minimumLeaseMonths,
            securityDeposit: input.securityDeposit,
          },
          update: {
            bedrooms: input.bedrooms,
            bathrooms: input.bathrooms,
            floorAreaSqft: input.floorAreaSqft,
            furnished: input.furnished,
            availableFrom: input.availableFrom,
            floorNumber: input.floorNumber,
            minimumLeaseMonths: input.minimumLeaseMonths,
            securityDeposit: input.securityDeposit,
          },
        });
        await tx.shortTermDetails.deleteMany({ where: { listingId: id } });
        return tx.listing.findUniqueOrThrow({ where: { id }, include: listingInclude });
      });
      return presentListing(listing, true);
    },

    /** Sends the provider's own DRAFT or REJECTED long-term listing to admin moderation (PENDING_REVIEW). */
    async submitLongTermListing(clerkUserId: string, id: string) {
      const provider = await requireProvider(database, clerkUserId);
      const existing = isUuid(id) ? await database.listing.findUnique({ where: { id } }) : null;
      if (!existing || existing.listingType !== ListingType.LONG_TERM)
        throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      if (existing.providerId !== provider.id)
        throw new ListingServiceError(403, "FORBIDDEN", "You do not own this listing.");
      if (
        existing.archivedAt ||
        (existing.status !== ListingStatus.DRAFT && existing.status !== ListingStatus.REJECTED)
      ) {
        throw new ListingServiceError(
          409,
          "LISTING_NOT_SUBMITTABLE",
          "Only draft or rejected listings can be submitted for review.",
        );
      }
      // The status condition guards against a concurrent submit or admin decision between the read and the write.
      const { count } = await database.listing.updateMany({
        where: {
          id,
          status: { in: [ListingStatus.DRAFT, ListingStatus.REJECTED] },
          archivedAt: null,
        },
        data: { status: ListingStatus.PENDING_REVIEW, publishedAt: null },
      });
      if (count === 0)
        throw new ListingServiceError(
          409,
          "LISTING_NOT_SUBMITTABLE",
          "Only draft or rejected listings can be submitted for review.",
        );
      const listing = await database.listing.findUniqueOrThrow({
        where: { id },
        include: listingInclude,
      });
      return presentListing(listing, true);
    },
  };
}
