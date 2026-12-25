import { randomUUID } from "node:crypto";
import {
  ListingStatus,
  ListingType,
  MediaType,
  Prisma,
  PropertyType,
  ShortTermCategory,
} from "@prisma/client";
import { prisma } from "../../core/db";
import { bootstrapUser, getMappedUser } from "../auth/auth.user-service";
import { ListingServiceError } from "../../core/errors";
import { externalCoverKey, planCoverPhoto } from "../media/media.cover-photo";
import {
  formatTime,
  listingInclude,
  type ListingWithDetails,
  type SerializedListing,
} from "../listings/listings.serializers";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage } from "../media/media.storage";

export const { presentListing } = createMediaPresenter(r2Storage);
import {
  parseShortTermListing,
  type ProviderEditableStatus,
  type ShortTermListingInput,
  type UpdateShortTermRequest,
} from "./venues.validation";
import { publicCoordinatesFor } from "../listings/listings.coordinates";

const STAY_CATEGORIES: ShortTermCategory[] = [
  ShortTermCategory.RESORT,
  ShortTermCategory.SHORT_STAY_FLAT,
];

/** The listing's propertyType is derived from its category on the server, never sent by the client. */
function propertyTypeFor(category: ShortTermCategory): PropertyType {
  return STAY_CATEGORIES.includes(category) ? PropertyType.STAY : PropertyType.VENUE;
}

/**
 * Returns the caller's provider profile, creating the application user (if needed) and a
 * PENDING-verification provider profile on first use. No role is granted here, and listings
 * created by a new profile can only reach DRAFT or PENDING_REVIEW, never PUBLISHED.
 */
export async function ensureProviderProfile(clerkUserId: string) {
  const user = await bootstrapUser(clerkUserId);
  try {
    return await prisma.providerProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id },
      update: {},
    });
  } catch (error) {
    // Two first-time requests can race on the unique userId; the loser reads the winner's row.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return prisma.providerProfile.findUniqueOrThrow({ where: { userId: user.id } });
    }
    throw error;
  }
}

/** Read-only lookup: does not create anything (GET requests must not change state). */
async function findProviderProfile(clerkUserId: string) {
  const user = await getMappedUser(clerkUserId);
  if (!user) return null;
  return prisma.providerProfile.findUnique({ where: { userId: user.id } });
}

async function assertAmenitiesExist(amenityIds: string[]) {
  if (amenityIds.length === 0) return;
  const found = await prisma.amenity.count({ where: { id: { in: amenityIds } } });
  if (found !== amenityIds.length) {
    throw new ListingServiceError(
      422,
      "UNKNOWN_FACILITY",
      "One or more selected facilities do not exist.",
    );
  }
}

function timeToDate(time: string | null): Date | null {
  return time ? new Date(`1970-01-01T${time}:00.000Z`) : null;
}

function listingColumns(input: ShortTermListingInput) {
  return {
    title: input.title,
    description: input.description,
    address: input.address,
    city: input.city,
    area: input.area,
    latitude: input.latitude === null ? null : new Prisma.Decimal(input.latitude),
    longitude: input.longitude === null ? null : new Prisma.Decimal(input.longitude),
    price: new Prisma.Decimal(input.price),
    propertyType: propertyTypeFor(input.category),
  };
}

function shortTermColumns(input: ShortTermListingInput) {
  return {
    category: input.category,
    pricingUnit: input.pricingUnit,
    sessionDurationMinutes: input.sessionDurationMinutes,
    capacity: input.capacity,
    durationUnit: input.durationUnit,
    minimumDuration: input.minimumDuration,
    maximumDuration: input.maximumDuration,
    checkInTime: timeToDate(input.checkInTime),
    checkOutTime: timeToDate(input.checkOutTime),
    rules: input.rules,
    cancellationPolicy: input.cancellationPolicy,
  };
}

function extraChargeRows(input: ShortTermListingInput) {
  return input.extraCharges.map((charge) => ({
    name: charge.name,
    amount: new Prisma.Decimal(charge.amount),
    chargeType: charge.chargeType,
    isMandatory: charge.isMandatory,
  }));
}

/** Converts a stored listing back into request shape so a partial update can be validated as a whole. */
function toEditableFields(listing: ListingWithDetails): Record<string, unknown> {
  const details = listing.shortTermDetails;
  return {
    title: listing.title,
    description: listing.description,
    address: listing.address,
    city: listing.city,
    area: listing.area,
    latitude: listing.latitude?.toString() ?? null,
    longitude: listing.longitude?.toString() ?? null,
    price: listing.price.toFixed(2),
    category: details?.category,
    pricingUnit: details?.pricingUnit,
    sessionDurationMinutes: details?.sessionDurationMinutes ?? null,
    capacity: details?.capacity,
    durationUnit: details?.durationUnit,
    minimumDuration: details?.minimumDuration ?? null,
    maximumDuration: details?.maximumDuration ?? null,
    checkInTime: formatTime(details?.checkInTime ?? null),
    checkOutTime: formatTime(details?.checkOutTime ?? null),
    rules: details?.rules ?? [],
    cancellationPolicy: details?.cancellationPolicy ?? null,
    extraCharges: listing.extraCharges.map((charge) => ({
      name: charge.name,
      amount: charge.amount.toFixed(2),
      chargeType: charge.chargeType,
      isMandatory: charge.isMandatory,
    })),
    amenityIds: listing.amenities.map(({ amenityId }) => amenityId),
  };
}

/**
 * Provider-side status rules (admin approval is a separate, future module):
 * - ARCHIVED listings are read-only.
 * - DRAFT is allowed from DRAFT, PENDING_REVIEW or REJECTED (published listings must be archived instead).
 * - PENDING_REVIEW is allowed from any non-archived status.
 * - Editing a PUBLISHED listing sends it back to PENDING_REVIEW so changes are re-moderated.
 * - REJECTED stays REJECTED after edits until the provider resubmits it.
 */
export function nextStatus(
  current: ListingStatus,
  requested: ProviderEditableStatus | null,
  hasContentChanges: boolean,
): ListingStatus {
  if (current === ListingStatus.ARCHIVED) {
    throw new ListingServiceError(409, "LISTING_ARCHIVED", "Archived listings cannot be changed.");
  }
  if (requested === ListingStatus.DRAFT && current === ListingStatus.PUBLISHED) {
    throw new ListingServiceError(
      409,
      "INVALID_STATUS_TRANSITION",
      "A published listing cannot return to draft. Archive it instead.",
    );
  }
  if (requested) return requested;
  if (hasContentChanges && current === ListingStatus.PUBLISHED) return ListingStatus.PENDING_REVIEW;
  return current;
}

/** 09:00-21:00 every day (stored as TIME). Hosts change these under Calendar > Weekly hours. */
export function defaultWeeklyHours() {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    startTime: new Date("1970-01-01T09:00:00.000Z"),
    endTime: new Date("1970-01-01T21:00:00.000Z"),
  }));
}

export async function createShortTermListing(
  clerkUserId: string,
  input: ShortTermListingInput,
  status: "DRAFT" | "PENDING_REVIEW",
  coverPhotoUrl: string | null = null,
): Promise<SerializedListing> {
  const profile = await ensureProviderProfile(clerkUserId);
  await assertAmenitiesExist(input.amenityIds);

  // The ID is generated here so the cover photo's storageKey can include it.
  const listingId = randomUUID();
  const listing = await prisma.listing.create({
    data: {
      id: listingId,
      ...listingColumns(input),
      ...publicCoordinatesFor(input),
      providerId: profile.id,
      listingType: ListingType.SHORT_TERM,
      status,
      shortTermDetails: { create: shortTermColumns(input) },
      extraCharges: { create: extraChargeRows(input) },
      // Without weekly hours a listing is closed and guests cannot book it, so start with editable defaults.
      availabilityRules: { create: defaultWeeklyHours() },
      amenities: { create: input.amenityIds.map((amenityId) => ({ amenityId })) },
      ...(coverPhotoUrl
        ? {
            media: {
              create: {
                storageKey: externalCoverKey(listingId),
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

/** Applies a cover-photo change (see cover-photo.ts) to the listing's ListingMedia rows. */
export async function applyCoverPhoto(
  transaction: Prisma.TransactionClient,
  listingId: string,
  url: string | null,
) {
  const existing = await transaction.listingMedia.findMany({
    where: { listingId },
    select: {
      id: true,
      storageKey: true,
      fileUrl: true,
      mediaType: true,
      isPrimary: true,
      displayOrder: true,
    },
  });
  const plan = planCoverPhoto(existing, url);
  switch (plan.kind) {
    case "none":
      return;
    case "update":
      await transaction.listingMedia.update({
        where: { id: plan.id },
        data: { fileUrl: plan.fileUrl },
      });
      return;
    case "create":
      if (plan.unsetPrimaryIds.length)
        await transaction.listingMedia.updateMany({
          where: { id: { in: plan.unsetPrimaryIds } },
          data: { isPrimary: false },
        });
      if (plan.shiftIds.length)
        await transaction.listingMedia.updateMany({
          where: { id: { in: plan.shiftIds } },
          data: { displayOrder: { increment: 1 } },
        });
      await transaction.listingMedia.create({
        data: {
          listingId,
          storageKey: externalCoverKey(listingId),
          fileUrl: plan.fileUrl,
          mediaType: MediaType.IMAGE,
          isPrimary: true,
          displayOrder: 0,
        },
      });
      return;
    case "remove":
      await transaction.listingMedia.deleteMany({ where: { id: { in: plan.ids } } });
      if (plan.promoteId)
        await transaction.listingMedia.update({
          where: { id: plan.promoteId },
          data: { isPrimary: true },
        });
      return;
  }
}

export async function listProviderListings(clerkUserId: string): Promise<SerializedListing[]> {
  const profile = await findProviderProfile(clerkUserId);
  if (!profile) return [];
  const listings = await prisma.listing.findMany({
    where: { providerId: profile.id },
    include: listingInclude,
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return Promise.all(listings.map((listing) => presentListing(listing, true)));
}

export async function findOwnedListing(
  clerkUserId: string,
  listingId: string,
): Promise<ListingWithDetails> {
  const profile = await findProviderProfile(clerkUserId);
  // Not-found and not-owned look identical so listing IDs cannot be probed.
  const listing = profile
    ? await prisma.listing.findFirst({
        where: { id: listingId, providerId: profile.id },
        include: listingInclude,
      })
    : null;
  if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
  return listing;
}

export async function getProviderListing(
  clerkUserId: string,
  listingId: string,
): Promise<SerializedListing> {
  return presentListing(await findOwnedListing(clerkUserId, listingId), true);
}

export async function updateShortTermListing(
  clerkUserId: string,
  listingId: string,
  request: UpdateShortTermRequest,
): Promise<SerializedListing> {
  const existing = await findOwnedListing(clerkUserId, listingId);
  if (existing.listingType !== ListingType.SHORT_TERM) {
    throw new ListingServiceError(
      409,
      "NOT_SHORT_TERM_LISTING",
      "Only short-term listings can be edited here.",
    );
  }

  // A cover photo change counts as a content change (a published listing goes back to review).
  const hasContentChanges =
    Object.keys(request.changes).length > 0 || request.coverPhotoUrl !== undefined;
  const status = nextStatus(existing.status, request.status, hasContentChanges);
  const statusColumns = {
    status,
    ...(status === ListingStatus.ARCHIVED ? { archivedAt: new Date() } : {}),
  };

  if (!hasContentChanges) {
    const listing = await prisma.listing.update({
      where: { id: listingId },
      data: statusColumns,
      include: listingInclude,
    });
    return presentListing(listing, true);
  }

  const input = parseShortTermListing({ ...toEditableFields(existing), ...request.changes });
  await assertAmenitiesExist(input.amenityIds);

  const listing = await prisma.$transaction(async (transaction) => {
    const details = shortTermColumns(input);
    await transaction.listing.update({
      where: { id: listingId },
      data: {
        ...listingColumns(input),
        ...publicCoordinatesFor(input, existing),
        ...statusColumns,
        shortTermDetails: { upsert: { create: details, update: details } },
      },
    });
    await transaction.listingExtraCharge.deleteMany({ where: { listingId } });
    await transaction.listingExtraCharge.createMany({
      data: extraChargeRows(input).map((row) => ({ ...row, listingId })),
    });
    await transaction.listingAmenity.deleteMany({ where: { listingId } });
    await transaction.listingAmenity.createMany({
      data: input.amenityIds.map((amenityId) => ({ listingId, amenityId })),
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
