import { randomInt } from "node:crypto";
import { ListingStatus, ListingType, Prisma, PropertyType, UserRole } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../db";
import { validateLongTermListingInput } from "./validation";

const listingInclude = {
  media: { orderBy: { displayOrder: "asc" as const } },
  longTermDetails: true,
  shortTermDetails: true,
  amenities: { include: { amenity: true } },
};
type ListingWithDetails = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

export class ListingServiceError extends Error {
  constructor(public readonly statusCode: number, public readonly code: string, message: string, public readonly details?: unknown) {
    super(message);
  }
}

export function serializeListing(listing: ListingWithDetails, owner = false) {
  const { latitude, longitude, publicLatitude, publicLongitude, ...safeListing } = listing;
  return {
    ...safeListing,
    ...(owner ? { latitude: latitude?.toString() ?? null, longitude: longitude?.toString() ?? null } : {}),
    price: listing.price.toString(),
    publicLatitude: publicLatitude?.toString() ?? null,
    publicLongitude: publicLongitude?.toString() ?? null,
    longTermDetails: listing.longTermDetails ? {
      ...listing.longTermDetails,
      floorAreaSqft: listing.longTermDetails.floorAreaSqft?.toString() ?? null,
      securityDeposit: listing.longTermDetails.securityDeposit?.toString() ?? null,
    } : null,
    media: listing.media.map(({ storageKey: _storageKey, ...media }) => media),
    amenities: listing.amenities.map(({ amenity }) => amenity),
  };
}

function queryValue(query: Record<string, unknown>, key: string): string | undefined {
  const value = query[key];
  return typeof value === "string" ? value : undefined;
}

function parseNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

function buildPublishedWhere(query: Record<string, unknown>): Prisma.ListingWhereInput {
  const q = queryValue(query, "q")?.trim() ?? "";
  const city = queryValue(query, "city")?.trim() ?? "";
  const typeValue = query.type;
  const type = typeValue === ListingType.LONG_TERM || typeValue === ListingType.SHORT_TERM ? typeValue : undefined;
  const propertyValue = query.propertyType;
  const propertyType = typeof propertyValue === "string" && Object.values(PropertyType).includes(propertyValue as PropertyType) ? propertyValue as PropertyType : undefined;
  const minPrice = query.minPrice === undefined ? undefined : parseNumber(query.minPrice, 0, Number.MAX_SAFE_INTEGER);
  const maxPrice = query.maxPrice === undefined ? undefined : parseNumber(query.maxPrice, 0, Number.MAX_SAFE_INTEGER);
  const bedrooms = query.bedrooms === undefined ? undefined : parseNumber(query.bedrooms, 0, 1000);

  if ((query.minPrice !== undefined && minPrice === undefined) || (query.maxPrice !== undefined && maxPrice === undefined) || (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) || (query.bedrooms !== undefined && (bedrooms === undefined || !Number.isInteger(bedrooms)))) {
    throw new ListingServiceError(400, "VALIDATION_ERROR", "One or more filters are invalid.");
  }
  if (typeValue !== undefined && !type) throw new ListingServiceError(400, "VALIDATION_ERROR", "Listing type is invalid.");
  if (propertyValue !== undefined && !propertyType) throw new ListingServiceError(400, "VALIDATION_ERROR", "Property type is invalid.");

  const boundKeys = ["north", "south", "east", "west"] as const;
  const hasBounds = boundKeys.some((key) => query[key] !== undefined);
  const north = parseNumber(query.north, -90, 90);
  const south = parseNumber(query.south, -90, 90);
  const east = parseNumber(query.east, -180, 180);
  const west = parseNumber(query.west, -180, 180);
  if (hasBounds && (boundKeys.some((key) => query[key] === undefined) || north === undefined || south === undefined || east === undefined || west === undefined || north < south || east < west)) {
    throw new ListingServiceError(400, "INVALID_BOUNDS", "Map bounds are invalid.");
  }

  return {
    status: ListingStatus.PUBLISHED,
    ...(type ? { listingType: type } : {}),
    ...(propertyType ? { propertyType } : {}),
    ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
    ...(minPrice !== undefined || maxPrice !== undefined ? { price: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}),
    ...(bedrooms !== undefined ? { longTermDetails: { bedrooms: { gte: bedrooms } } } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { area: { contains: q, mode: "insensitive" } }] } : {}),
    ...(hasBounds ? { publicLatitude: { gte: south, lte: north }, publicLongitude: { gte: west, lte: east } } : {}),
  };
}

async function providerFor(database: PrismaClient, clerkUserId: string) {
  const user = await database.user.findUnique({ where: { clerkUserId }, include: { roles: true, providerProfile: true } });
  if (!user || !user.isActive || !user.roles.some(({ role }) => role === UserRole.PROVIDER) || !user.providerProfile || user.providerProfile.verificationStatus !== "VERIFIED") return null;
  return user.providerProfile;
}

async function requireProvider(database: PrismaClient, clerkUserId: string) {
  const provider = await providerFor(database, clerkUserId);
  if (!provider) throw new ListingServiceError(403, "FORBIDDEN", "An active verified provider account is required.");
  return provider;
}

function approximateCoordinates(latitude: number, longitude: number) {
  function shifted(value: number, min: number, max: number) {
    let offset = (randomInt(0, 4001) - 2000) / 1_000_000;
    if (value + offset < min || value + offset > max) offset *= -1;
    return Math.max(min, Math.min(max, value + offset));
  }
  return { publicLatitude: shifted(latitude, -90, 90), publicLongitude: shifted(longitude, -180, 180) };
}

export function createListingsService(database: PrismaClient = prisma) {
  return {
    async listPublishedListings(query: Record<string, unknown>) {
      const where = buildPublishedWhere(query);
      const listings = await database.listing.findMany({ where, include: listingInclude, orderBy: { publishedAt: "desc" }, take: 50 });
      return listings.map((listing) => serializeListing(listing));
    },

    async getMyListings(clerkUserId: string) {
      const provider = await requireProvider(database, clerkUserId);
      const listings = await database.listing.findMany({ where: { providerId: provider.id, listingType: ListingType.LONG_TERM, archivedAt: null }, include: listingInclude, orderBy: { updatedAt: "desc" } });
      return listings.map((listing) => serializeListing(listing, true));
    },

    async getPublishedListing(id: string) {
      const listing = await database.listing.findFirst({ where: { id, status: ListingStatus.PUBLISHED }, include: listingInclude });
      if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      return serializeListing(listing);
    },

    async createLongTermListing(clerkUserId: string, body: unknown) {
      const provider = await requireProvider(database, clerkUserId);
      const result = validateLongTermListingInput(body);
      if (!result.data) throw new ListingServiceError(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", result.errors);
      const input = result.data;
      const publicCoordinates = approximateCoordinates(input.latitude, input.longitude);
      const listing = await database.$transaction((tx) => tx.listing.create({
        data: {
          providerId: provider.id, title: input.title, description: input.description, listingType: ListingType.LONG_TERM,
          propertyType: input.propertyType, status: ListingStatus.DRAFT, publishedAt: null, address: input.address,
          city: input.city, area: input.area, latitude: input.latitude, longitude: input.longitude, ...publicCoordinates,
          price: input.price, currency: "BDT",
          longTermDetails: { create: { bedrooms: input.bedrooms, bathrooms: input.bathrooms, floorAreaSqft: input.floorAreaSqft, furnished: input.furnished, availableFrom: input.availableFrom, floorNumber: input.floorNumber, minimumLeaseMonths: input.minimumLeaseMonths, securityDeposit: input.securityDeposit } },
        }, include: listingInclude,
      }));
      return serializeListing(listing, true);
    },

    async updateLongTermListing(clerkUserId: string, id: string, body: unknown) {
      const provider = await requireProvider(database, clerkUserId);
      const existing = await database.listing.findUnique({ where: { id } });
      if (!existing || existing.listingType !== ListingType.LONG_TERM) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      if (existing.providerId !== provider.id) throw new ListingServiceError(403, "FORBIDDEN", "You do not own this listing.");
      if (existing.archivedAt || (existing.status !== ListingStatus.DRAFT && existing.status !== ListingStatus.REJECTED)) throw new ListingServiceError(409, "LISTING_NOT_EDITABLE", "Only draft or rejected listings can be edited.");
      const result = validateLongTermListingInput(body);
      if (!result.data) throw new ListingServiceError(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", result.errors);
      const input = result.data;
      const previousLatitude = existing.latitude === null ? null : Number(existing.latitude);
      const previousLongitude = existing.longitude === null ? null : Number(existing.longitude);
      const locationChanged = previousLatitude !== input.latitude || previousLongitude !== input.longitude;
      const publicCoordinates = !locationChanged && existing.publicLatitude !== null && existing.publicLongitude !== null
        ? { publicLatitude: Number(existing.publicLatitude), publicLongitude: Number(existing.publicLongitude) }
        : approximateCoordinates(input.latitude, input.longitude);
      const listing = await database.$transaction(async (tx) => {
        await tx.listing.update({ where: { id }, data: { title: input.title, description: input.description, propertyType: input.propertyType, address: input.address, city: input.city, area: input.area, latitude: input.latitude, longitude: input.longitude, ...publicCoordinates, price: input.price, currency: "BDT", listingType: ListingType.LONG_TERM, publishedAt: null } });
        await tx.longTermDetails.upsert({ where: { listingId: id }, create: { listingId: id, bedrooms: input.bedrooms, bathrooms: input.bathrooms, floorAreaSqft: input.floorAreaSqft, furnished: input.furnished, availableFrom: input.availableFrom, floorNumber: input.floorNumber, minimumLeaseMonths: input.minimumLeaseMonths, securityDeposit: input.securityDeposit }, update: { bedrooms: input.bedrooms, bathrooms: input.bathrooms, floorAreaSqft: input.floorAreaSqft, furnished: input.furnished, availableFrom: input.availableFrom, floorNumber: input.floorNumber, minimumLeaseMonths: input.minimumLeaseMonths, securityDeposit: input.securityDeposit } });
        await tx.shortTermDetails.deleteMany({ where: { listingId: id } });
        return tx.listing.findUniqueOrThrow({ where: { id }, include: listingInclude });
      });
      return serializeListing(listing, true);
    },
  };
}

export const listingsService = createListingsService();
