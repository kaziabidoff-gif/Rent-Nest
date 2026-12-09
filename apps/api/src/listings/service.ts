import { ListingStatus, ListingType, Prisma, UserRole } from "@prisma/client";
import type { PropertyType } from "@prisma/client";
import { prisma } from "../db";
import { getMappedUser } from "../auth/user-service";
import type { ValidatedLongTermListing } from "./validation";

export class ListingServiceError extends Error {
       constructor(
              public readonly statusCode: number,
              public readonly code: string,
              message: string,
       ) {
              super(message);
       }
}

// ASSUMPTION (not yet approved): a provider may edit only DRAFT or REJECTED listings.
// Editing PUBLISHED / PENDING_REVIEW / ARCHIVED listings would let a provider change
// content that an Admin has already reviewed, so it is blocked until the team decides.
const EDITABLE_STATUSES: ListingStatus[] = [ListingStatus.DRAFT, ListingStatus.REJECTED];

const PUBLIC_LISTING_LIMIT = 50;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const listingInclude = {
       media: { orderBy: { displayOrder: "asc" as const }, take: 1 },
       longTermDetails: true,
       shortTermDetails: true,
       amenities: { include: { amenity: true } },
};

type ListingWithDetails = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

// Same output shape as the existing serializer in routes.ts (Decimal -> string, no storageKey, flat amenities).
export function serializeListing(listing: ListingWithDetails) {
       return {
              ...listing,
              price: listing.price.toString(),
              latitude: listing.latitude?.toString() ?? null,
              longitude: listing.longitude?.toString() ?? null,
              longTermDetails: listing.longTermDetails
                     ? { ...listing.longTermDetails, floorAreaSqft: listing.longTermDetails.floorAreaSqft?.toString() ?? null, securityDeposit: listing.longTermDetails.securityDeposit?.toString() ?? null }
                     : null,
              media: listing.media.map(({ storageKey: _storageKey, ...media }) => media),
              amenities: listing.amenities.map(({ amenity }) => amenity),
       };
}

// Finds the logged-in provider's ProviderProfile, or throws a clear error.
// The role and the profile come from our own database, never from the client.
async function requireProviderProfile(clerkUserId: string) {
       const user = await getMappedUser(clerkUserId);
       if (!user) {
              throw new ListingServiceError(403, "ACCOUNT_NOT_SET_UP", "The application account has not been created yet.");
       }
       if (!user.roles.includes(UserRole.PROVIDER)) {
              throw new ListingServiceError(403, "PROVIDER_ROLE_REQUIRED", "Only providers can manage listings.");
       }

       const providerProfile = await prisma.providerProfile.findUnique({ where: { userId: user.id } });
       if (!providerProfile) {
              throw new ListingServiceError(403, "PROVIDER_PROFILE_REQUIRED", "A provider profile is required to manage listings.");
       }
       return providerProfile;
}

// Fields that belong to the `listings` table. status/providerId/currency are never taken from the client.
function toListingFields(data: ValidatedLongTermListing) {
       return {
              title: data.title,
              description: data.description,
              propertyType: data.propertyType,
              address: data.address,
              city: data.city,
              area: data.area,
              latitude: data.latitude,
              longitude: data.longitude,
              price: data.price,
       };
}

// Fields that belong to the `long_term_details` table. availableFrom is a @db.Date column.
function toLongTermFields(data: ValidatedLongTermListing) {
       return {
              bedrooms: data.bedrooms,
              bathrooms: data.bathrooms,
              floorAreaSqft: data.floorAreaSqft,
              furnished: data.furnished,
              availableFrom: new Date(`${data.availableFrom}T00:00:00.000Z`),
              floorNumber: data.floorNumber,
              minimumLeaseMonths: data.minimumLeaseMonths,
              securityDeposit: data.securityDeposit,
       };
}

export async function createLongTermListing(clerkUserId: string, data: ValidatedLongTermListing) {
       const providerProfile = await requireProviderProfile(clerkUserId);

       // One transaction: either both rows are saved, or neither.
       const listing = await prisma.$transaction(async (transaction) => {
              const created = await transaction.listing.create({
                     data: {
                            ...toListingFields(data),
                            providerId: providerProfile.id,
                            listingType: ListingType.LONG_TERM,
                            status: ListingStatus.DRAFT,
                     },
              });
              await transaction.longTermDetails.create({ data: { ...toLongTermFields(data), listingId: created.id } });
              return transaction.listing.findUniqueOrThrow({ where: { id: created.id }, include: listingInclude });
       });

       return serializeListing(listing);
}

export async function getProviderListings(clerkUserId: string) {
       const providerProfile = await requireProviderProfile(clerkUserId);

       // Only LONG_TERM here: short-term listings belong to another feature.
       const listings = (await prisma.listing.findMany({
              where: { providerId: providerProfile.id, listingType: ListingType.LONG_TERM, status: { not: ListingStatus.ARCHIVED } },
              include: listingInclude,
              orderBy: { createdAt: "desc" },
       })) as ListingWithDetails[];

       return listings.map(serializeListing);
}

export async function updateLongTermListing(clerkUserId: string, listingId: string, data: ValidatedLongTermListing) {
       const providerProfile = await requireProviderProfile(clerkUserId);

       // Same answer for "does not exist" and "belongs to someone else": do not leak that an id exists.
       const notFound = new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
       if (!UUID_PATTERN.test(listingId)) throw notFound;

       const listing = await prisma.$transaction(async (transaction) => {
              const existing = await transaction.listing.findUnique({ where: { id: listingId }, select: { providerId: true, listingType: true, status: true } });
              if (!existing || existing.providerId !== providerProfile.id || existing.listingType !== ListingType.LONG_TERM) throw notFound;
              if (!EDITABLE_STATUSES.includes(existing.status)) {
                     throw new ListingServiceError(409, "LISTING_NOT_EDITABLE", `A listing with status ${existing.status} cannot be edited.`);
              }

              // status is deliberately not touched here.
              await transaction.listing.update({ where: { id: listingId }, data: toListingFields(data) });
              const longTermFields = toLongTermFields(data);
              await transaction.longTermDetails.upsert({
                     where: { listingId },
                     update: longTermFields,
                     create: { ...longTermFields, listingId },
              });
              return transaction.listing.findUniqueOrThrow({ where: { id: listingId }, include: listingInclude });
       });

       return serializeListing(listing);
}

export type PublicListingFilters = {
       q?: string;
       city?: string;
       type?: ListingType;
       propertyType?: PropertyType;
       minPrice?: string; // already validated decimal string
       maxPrice?: string; // already validated decimal string
       bedrooms?: number; // exact match, long-term listings only
};

// Same behaviour as the current GET /: only PUBLISHED, newest first, max 50.
export async function listPublishedListings(filters: PublicListingFilters = {}) {
       const q = filters.q?.trim();
       const city = filters.city?.trim();

       const where: Prisma.ListingWhereInput = {
              status: ListingStatus.PUBLISHED,
              ...(filters.type ? { listingType: filters.type } : {}),
              ...(filters.propertyType ? { propertyType: filters.propertyType } : {}),
              ...(city ? { city: { contains: city, mode: Prisma.QueryMode.insensitive } } : {}),
              ...(q
                     ? {
                            OR: [
                                   { title: { contains: q, mode: Prisma.QueryMode.insensitive } },
                                   { description: { contains: q, mode: Prisma.QueryMode.insensitive } },
                                   { area: { contains: q, mode: Prisma.QueryMode.insensitive } },
                            ],
                     }
                     : {}),
              ...(filters.minPrice !== undefined || filters.maxPrice !== undefined
                     ? { price: { ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}), ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}) } }
                     : {}),
              ...(filters.bedrooms !== undefined ? { longTermDetails: { is: { bedrooms: filters.bedrooms } } } : {}),
       };

       const listings = (await prisma.listing.findMany({
              where,
              include: listingInclude,
              orderBy: { publishedAt: "desc" },
              take: PUBLIC_LISTING_LIMIT,
       })) as ListingWithDetails[];

       return listings.map(serializeListing);
}

// Returns null when the listing does not exist, is not PUBLISHED, or the id is not a valid UUID.
export async function getPublishedListingById(id: string) {
       if (!UUID_PATTERN.test(id)) return null;

       const listing = await prisma.listing.findFirst({ where: { id, status: ListingStatus.PUBLISHED }, include: listingInclude });
       return listing ? serializeListing(listing) : null;
}