import { randomUUID } from "node:crypto";
import { ListingStatus, ListingType, MediaType, Prisma, PropertyType } from "@prisma/client";
import { prisma } from "../../core/db";
import { publicCoordinatesFor } from "../listings/listings.coordinates";
import { ListingServiceError } from "../../core/errors";
import { externalCoverKey } from "../media/media.cover-photo";
import {
  applyCoverPhoto,
  ensureProviderProfile,
  findOwnedListing,
  nextStatus,
  presentListing,
} from "../venues/venues.service";
import {
  listingInclude,
  type ListingWithDetails,
  type SerializedListing,
} from "../listings/listings.serializers";
import {
  parseExperience,
  type ExperienceInput,
  type UpdateExperienceRequest,
} from "./experiences.validation";

function columnsOf(input: ExperienceInput) {
  const { title, description, address, city, area, latitude, longitude, price, ...details } = input;
  return {
    listing: {
      title,
      description,
      address,
      city,
      area,
      latitude: new Prisma.Decimal(latitude),
      longitude: new Prisma.Decimal(longitude),
      price: new Prisma.Decimal(price),
      propertyType: PropertyType.OTHER,
    },
    details,
  };
}

/** Converts a stored experience back into request shape so a partial update can be validated as a whole. */
function toEditableFields(listing: ListingWithDetails): Record<string, unknown> {
  const {
    id: _id,
    listingId: _listingId,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...details
  } = listing.experienceDetails!;
  return {
    title: listing.title,
    description: listing.description,
    address: listing.address,
    city: listing.city,
    area: listing.area,
    latitude: listing.latitude?.toString() ?? null,
    longitude: listing.longitude?.toString() ?? null,
    price: listing.price.toFixed(2),
    ...details,
  };
}

export async function createExperience(
  clerkUserId: string,
  input: ExperienceInput,
  status: "DRAFT" | "PENDING_REVIEW",
  coverPhotoUrl: string | null,
): Promise<SerializedListing> {
  const profile = await ensureProviderProfile(clerkUserId);
  const id = randomUUID();
  const columns = columnsOf(input);
  const listing = await prisma.listing.create({
    data: {
      id,
      ...columns.listing,
      ...publicCoordinatesFor(input),
      providerId: profile.id,
      listingType: ListingType.EXPERIENCE,
      status,
      experienceDetails: { create: columns.details },
      ...(coverPhotoUrl
        ? {
            media: {
              create: {
                storageKey: externalCoverKey(id),
                fileUrl: coverPhotoUrl,
                mediaType: MediaType.IMAGE,
                isPrimary: true,
                displayOrder: 0,
              },
            },
          }
        : {}),
    },
    include: listingInclude,
  });
  return presentListing(listing, true);
}

export async function updateExperience(
  clerkUserId: string,
  listingId: string,
  request: UpdateExperienceRequest,
): Promise<SerializedListing> {
  const existing = await findOwnedListing(clerkUserId, listingId);
  if (existing.listingType !== ListingType.EXPERIENCE || !existing.experienceDetails) {
    throw new ListingServiceError(409, "NOT_AN_EXPERIENCE", "Only experiences can be edited here.");
  }
  const hasContentChanges =
    Object.keys(request.changes).length > 0 || request.coverPhotoUrl !== undefined;
  const status = nextStatus(existing.status, request.status, hasContentChanges);
  const statusColumns = {
    status,
    ...(status === ListingStatus.ARCHIVED ? { archivedAt: new Date() } : {}),
  };
  const input =
    Object.keys(request.changes).length > 0
      ? parseExperience({ ...toEditableFields(existing), ...request.changes })
      : null;

  const listing = await prisma.$transaction(async (transaction) => {
    const columns = input ? columnsOf(input) : null;
    await transaction.listing.update({
      where: { id: listingId },
      data: {
        ...statusColumns,
        ...(input && columns
          ? {
              ...columns.listing,
              ...publicCoordinatesFor(input, existing),
              experienceDetails: { update: columns.details },
            }
          : {}),
      },
    });
    if (request.coverPhotoUrl !== undefined)
      await applyCoverPhoto(transaction, listingId, request.coverPhotoUrl);
    return transaction.listing.findUniqueOrThrow({
      where: { id: listingId },
      include: listingInclude,
    });
  });
  return presentListing(listing, true);
}
