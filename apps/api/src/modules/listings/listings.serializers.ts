import type { ListingMedia, Prisma } from "@prisma/client";
import type { ItineraryStep } from "../experiences/experiences.validation";

export const listingInclude = {
  // Cover (isPrimary) first, then the provider's order; createdAt breaks ties so the order is stable.
  media: { orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }, { createdAt: "asc" }] },
  longTermDetails: true,
  shortTermDetails: true,
  experienceDetails: true,
  extraCharges: { orderBy: [{ isMandatory: "desc" }, { name: "asc" }] },
  amenities: { include: { amenity: true } },
  pendingChange: true,
  provider: { select: { verificationStatus: true, idCheckedAt: true } },
} satisfies Prisma.ListingInclude;

export type ListingWithDetails = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

/**
 * Decimal columns are returned as JSON numbers. Values are Decimal(12,2) or Decimal(10,7), so they
 * round-trip exactly through a double; clients must not use them for authoritative money arithmetic.
 */
function toNumber(value: Prisma.Decimal): number;
function toNumber(value: Prisma.Decimal | null): number | null;
function toNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value.toString());
}

/** Prisma represents TIME columns as a Date on 1970-01-01 UTC; expose them as "HH:MM". */
export function formatTime(value: Date | null): string | null {
  if (!value) return null;
  return value.toISOString().slice(11, 16);
}

/** storageKey is an internal R2 object key and is never exposed. */
export function serializeMedia(media: ListingMedia) {
  return {
    id: media.id,
    listingId: media.listingId,
    fileUrl: media.fileUrl,
    mediaType: media.mediaType,
    isPrimary: media.isPrimary,
    displayOrder: media.displayOrder,
    isPending: media.isPending,
    createdAt: media.createdAt,
  };
}

/** A photo waiting for approval is for the owner and admins only. */
export function visibleMedia(listing: ListingWithDetails, owner: boolean) {
  return owner ? listing.media : listing.media.filter((item) => !item.isPending);
}

/** The values an owner has changed that the public does not see yet. */
function serializeChange(change: ListingWithDetails["pendingChange"]) {
  if (!change) return null;
  return {
    price: toNumber(change.price),
    address: change.address,
    city: change.city,
    area: change.area,
    latitude: toNumber(change.latitude),
    longitude: toNumber(change.longitude),
    removedMediaIds: change.removedMediaIds,
  };
}

/**
 * The single listing serializer for public and provider responses.
 * Public responses expose only the approximate `publicLatitude/publicLongitude`; the exact
 * `latitude/longitude` and `providerId` are included only when `owner` is true.
 */
export function serializeListing(listing: ListingWithDetails, owner = false) {
  const {
    longTermDetails: longTerm,
    shortTermDetails: shortTerm,
    experienceDetails: experience,
  } = listing;

  return {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    listingType: listing.listingType,
    propertyType: listing.propertyType,
    status: listing.status,
    // A home's street address and an experience's meeting point are shared later, not on public pages.
    address:
      !owner && (experience || listing.listingType === "LONG_TERM")
        ? (listing.area ?? listing.city)
        : listing.address,
    city: listing.city,
    area: listing.area,
    ...(owner
      ? {
          providerId: listing.providerId,
          latitude: toNumber(listing.latitude),
          longitude: toNumber(listing.longitude),
          pendingChange: serializeChange(listing.pendingChange ?? null),
          availabilityAskedAt: listing.availabilityAskedAt,
        }
      : {}),
    hostIdChecked:
      listing.provider?.verificationStatus === "VERIFIED" && listing.provider.idCheckedAt !== null,
    publicLatitude: toNumber(listing.publicLatitude),
    publicLongitude: toNumber(listing.publicLongitude),
    price: toNumber(listing.price),
    currency: listing.currency,
    publishedAt: listing.publishedAt,
    archivedAt: listing.archivedAt,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
    longTermDetails: longTerm
      ? {
          bedrooms: longTerm.bedrooms,
          bathrooms: longTerm.bathrooms,
          floorAreaSqft: toNumber(longTerm.floorAreaSqft),
          floorNumber: longTerm.floorNumber,
          furnished: longTerm.furnished,
          availableFrom: longTerm.availableFrom,
          minimumLeaseMonths: longTerm.minimumLeaseMonths,
          securityDeposit: toNumber(longTerm.securityDeposit),
        }
      : null,
    shortTermDetails: shortTerm
      ? {
          category: shortTerm.category,
          pricingUnit: shortTerm.pricingUnit,
          sessionDurationMinutes: shortTerm.sessionDurationMinutes,
          capacity: shortTerm.capacity,
          durationUnit: shortTerm.durationUnit,
          minimumDuration: shortTerm.minimumDuration,
          maximumDuration: shortTerm.maximumDuration,
          checkInTime: formatTime(shortTerm.checkInTime),
          checkOutTime: formatTime(shortTerm.checkOutTime),
          instantBooking: shortTerm.instantBooking,
          rules: shortTerm.rules,
          cancellationPolicy: shortTerm.cancellationPolicy,
        }
      : null,
    experienceDetails: experience
      ? {
          category: experience.category,
          durationMinutes: experience.durationMinutes,
          cutoffMinutes: experience.cutoffMinutes,
          maxGuests: experience.maxGuests,
          hostStory: experience.hostStory,
          languages: experience.languages,
          included: experience.included,
          notIncluded: experience.notIncluded,
          whatToBring: experience.whatToBring,
          restrictions: experience.restrictions,
          itinerary: experience.itinerary as ItineraryStep[],
          ...(owner ? { meetingPoint: experience.meetingPoint } : {}),
        }
      : null,
    extraCharges: listing.extraCharges.map((charge) => ({
      id: charge.id,
      name: charge.name,
      amount: toNumber(charge.amount),
      chargeType: charge.chargeType,
      isMandatory: charge.isMandatory,
    })),
    media: visibleMedia(listing, owner).map(serializeMedia),
    amenities: listing.amenities
      .map(({ amenity }) => ({ id: amenity.id, name: amenity.name, icon: amenity.icon }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export type SerializedListing = ReturnType<typeof serializeListing>;
