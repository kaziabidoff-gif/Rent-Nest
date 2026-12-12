import { randomInt, randomUUID } from "node:crypto";
import { ListingStatus, ListingType, MediaType, Prisma, PropertyType, UserRole } from "@prisma/client";
import type { ListingMedia, PrismaClient } from "@prisma/client";
import { prisma } from "../db";
import { validateLongTermListingInput } from "./validation";
import { ListingServiceError } from "./errors";
import { generateListingDescription, validateDescriptionRequest } from "./description-generator";
import {
  MAX_MEDIA_PER_LISTING, MAX_VIDEOS_PER_LISTING, PRESIGNED_UPLOAD_TTL_SECONDS, MediaStorageNotConfiguredError,
  mediaRuleFor, r2Storage, sanitizeFileName, validateMediaUpload, type MediaStorage,
} from "./r2-storage";

const listingInclude = {
  media: { orderBy: [{ displayOrder: "asc" as const }, { createdAt: "asc" as const }] },
  longTermDetails: true,
  shortTermDetails: true,
  amenities: { include: { amenity: true } },
};
type ListingWithDetails = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

export { ListingServiceError };

/** Storage keys stay server-side; clients only receive the public file URL. */
export function serializeMedia({ storageKey: _storageKey, ...media }: ListingMedia) {
  return media;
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
    media: listing.media.map(serializeMedia),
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

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mediaOrder = { orderBy: [{ displayOrder: "asc" as const }, { createdAt: "asc" as const }] };

function storageUnavailable(): never {
  throw new ListingServiceError(503, "MEDIA_STORAGE_NOT_CONFIGURED", "Media uploads are unavailable because Cloudflare R2 is not configured on the API server.");
}

/** Serializes concurrent media changes for one listing so quotas, ordering and the cover stay consistent. */
async function lockListing(tx: Prisma.TransactionClient, listingId: string) {
  await tx.$queryRaw`SELECT id FROM listings WHERE id = ${listingId}::uuid FOR UPDATE`;
}

function assertMediaQuota(media: Array<Pick<ListingMedia, "mediaType">>, mediaType: MediaType) {
  if (media.length >= MAX_MEDIA_PER_LISTING) throw new ListingServiceError(409, "MEDIA_LIMIT_REACHED", `A listing can have at most ${MAX_MEDIA_PER_LISTING} photos and videos.`);
  if (mediaType === MediaType.VIDEO && media.filter((item) => item.mediaType === MediaType.VIDEO).length >= MAX_VIDEOS_PER_LISTING) {
    throw new ListingServiceError(409, "VIDEO_LIMIT_REACHED", `A listing can have at most ${MAX_VIDEOS_PER_LISTING} videos.`);
  }
}

/** Rewrites displayOrder as 0..n-1 and guarantees exactly one IMAGE cover when any image exists. */
async function normalizeMedia(tx: Prisma.TransactionClient, ordered: ListingMedia[], primaryId: string | null) {
  const coverId = primaryId ?? ordered.find((item) => item.mediaType === MediaType.IMAGE)?.id ?? null;
  for (const [index, item] of ordered.entries()) {
    const isPrimary = item.id === coverId;
    if (item.displayOrder !== index || item.isPrimary !== isPrimary) {
      await tx.listingMedia.update({ where: { id: item.id }, data: { displayOrder: index, isPrimary } });
    }
  }
}

export function createListingsService(database: PrismaClient = prisma, storage: MediaStorage = r2Storage) {
  async function requireEditableListing(clerkUserId: string, listingId: string) {
    const provider = await requireProvider(database, clerkUserId);
    const listing = uuidPattern.test(listingId) ? await database.listing.findUnique({ where: { id: listingId } }) : null;
    if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
    if (listing.providerId !== provider.id) throw new ListingServiceError(403, "FORBIDDEN", "You do not own this listing.");
    if (listing.archivedAt || (listing.status !== ListingStatus.DRAFT && listing.status !== ListingStatus.REJECTED)) {
      throw new ListingServiceError(409, "LISTING_NOT_EDITABLE", "Photos and videos can only be changed on draft or rejected listings.");
    }
    return listing;
  }

  /**
   * Private buckets (no R2_PUBLIC_BASE_URL) store fileUrl as null; each response gets a fresh signed GET URL
   * instead. Signing is local (no network call). A signing failure keeps the stored URL rather than failing the read.
   */
  async function presentMedia(media: ListingMedia) {
    const serialized = serializeMedia(media);
    if (storage.publicUrlFor(media.storageKey) !== null || !storage.isConfigured()) return serialized;
    try {
      return { ...serialized, fileUrl: await storage.createPresignedDownloadUrl(media.storageKey) };
    } catch (error) {
      console.error(`[LISTINGS] MEDIA_URL_SIGN_FAILED for media ${media.id}:`, error instanceof Error ? error.message : error);
      return serialized;
    }
  }

  async function presentListing(listing: ListingWithDetails, owner = false) {
    return { ...serializeListing(listing, owner), media: await Promise.all(listing.media.map(presentMedia)) };
  }

  return {
    async listPublishedListings(query: Record<string, unknown>) {
      const where = buildPublishedWhere(query);
      const listings = await database.listing.findMany({ where, include: listingInclude, orderBy: { publishedAt: "desc" }, take: 50 });
      return Promise.all(listings.map((listing) => presentListing(listing)));
    },

    async getMyListings(clerkUserId: string) {
      const provider = await requireProvider(database, clerkUserId);
      const listings = await database.listing.findMany({ where: { providerId: provider.id, listingType: ListingType.LONG_TERM, archivedAt: null }, include: listingInclude, orderBy: { updatedAt: "desc" } });
      return Promise.all(listings.map((listing) => presentListing(listing, true)));
    },

    async getPublishedListing(id: string) {
      const listing = await database.listing.findFirst({ where: { id, status: ListingStatus.PUBLISHED }, include: listingInclude });
      if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      return presentListing(listing);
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
      return presentListing(listing, true);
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
      return presentListing(listing, true);
    },

    /** Drafts a listing description with Gemini for the provider to review; nothing is saved. */
    async generateListingDescription(clerkUserId: string, body: unknown) {
      await requireProvider(database, clerkUserId);
      const result = validateDescriptionRequest(body);
      if (!result.data) throw new ListingServiceError(400, "VALIDATION_ERROR", "Please add the listing details needed to write a description.", result.errors);
      return { description: await generateListingDescription(result.data) };
    },

    async createMediaPresignedUpload(clerkUserId: string, listingId: string, body: unknown) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      const result = validateMediaUpload(body);
      if (!result.data) throw new ListingServiceError(400, "VALIDATION_ERROR", "The selected file cannot be uploaded.", result.errors);
      const input = result.data;
      assertMediaQuota(await database.listingMedia.findMany({ where: { listingId: listing.id }, select: { mediaType: true } }), input.mediaType);
      if (!storage.isConfigured()) storageUnavailable();
      const storageKey = `listings/${listing.id}/${randomUUID()}-${sanitizeFileName(input.fileName, input.extension)}`;
      try {
        const uploadUrl = await storage.createPresignedPutUrl(storageKey, input.contentType, input.sizeBytes, PRESIGNED_UPLOAD_TTL_SECONDS);
        // For a private bucket the returned fileUrl is a signed preview URL; it is not what gets stored.
        const fileUrl = storage.publicUrlFor(storageKey) ?? await storage.createPresignedDownloadUrl(storageKey);
        return { uploadUrl, storageKey, fileUrl, mediaType: input.mediaType, expiresInSeconds: PRESIGNED_UPLOAD_TTL_SECONDS };
      } catch (error) {
        if (error instanceof MediaStorageNotConfiguredError) storageUnavailable();
        throw error;
      }
    },

    async confirmListingMediaUpload(clerkUserId: string, listingId: string, body: unknown) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
      const storageKey = typeof input.storageKey === "string" ? input.storageKey : "";
      const prefix = `listings/${listing.id}/`;
      const errors: Array<{ field: string; message: string }> = [];
      if (!storageKey.startsWith(prefix) || !/^[0-9a-f-]{36}-[a-z0-9-]+\.[a-z0-9]+$/.test(storageKey.slice(prefix.length))) errors.push({ field: "storageKey", message: "The upload key does not belong to this listing." });
      const mediaType = input.mediaType === MediaType.IMAGE || input.mediaType === MediaType.VIDEO ? input.mediaType : undefined;
      if (!mediaType) errors.push({ field: "mediaType", message: "Media type must be IMAGE or VIDEO." });
      if (input.isPrimary !== undefined && typeof input.isPrimary !== "boolean") errors.push({ field: "isPrimary", message: "isPrimary must be true or false." });
      if (input.isPrimary === true && mediaType === MediaType.VIDEO) errors.push({ field: "isPrimary", message: "A video cannot be the cover image." });
      if (errors.length || !mediaType) throw new ListingServiceError(400, "VALIDATION_ERROR", "The uploaded file could not be attached.", errors);
      if (!storage.isConfigured()) storageUnavailable();

      // The URL is derived on the server. With a public bucket a client-supplied URL must match it exactly;
      // with a private bucket the client's (signed preview) URL is ignored and fileUrl is stored as null.
      const fileUrl = storage.publicUrlFor(storageKey);
      if (fileUrl !== null && input.fileUrl !== fileUrl) throw new ListingServiceError(400, "VALIDATION_ERROR", "The uploaded file could not be attached.", [{ field: "fileUrl", message: "The file URL does not match the upload key." }]);

      // Confirm the object really exists in R2 and matches the declared type and limits.
      const stored = await storage.headObject(storageKey);
      if (!stored) throw new ListingServiceError(400, "MEDIA_NOT_UPLOADED", "The file was not found in storage. Upload it before confirming.");
      const rule = mediaRuleFor(stored.contentType);
      if (!rule || rule.mediaType !== mediaType || stored.sizeBytes === undefined || stored.sizeBytes > rule.maxBytes) {
        await storage.deleteObject(storageKey).catch((error: unknown) => console.error("[LISTINGS] MEDIA_CLEANUP_FAILED:", error));
        throw new ListingServiceError(400, "VALIDATION_ERROR", "The uploaded file does not match the allowed type or size.", [{ field: "storageKey", message: "Uploaded file type or size is not allowed." }]);
      }

      try {
        const created = await database.$transaction(async (tx) => {
          await lockListing(tx, listing.id);
          const existing = await tx.listingMedia.findMany({ where: { listingId: listing.id }, ...mediaOrder });
          assertMediaQuota(existing, mediaType);
          const hasCover = existing.some((item) => item.isPrimary && item.mediaType === MediaType.IMAGE);
          const isPrimary = mediaType === MediaType.IMAGE && (input.isPrimary === true || !hasCover);
          if (isPrimary) await tx.listingMedia.updateMany({ where: { listingId: listing.id, isPrimary: true }, data: { isPrimary: false } });
          const displayOrder = existing.reduce((max, item) => Math.max(max, item.displayOrder), -1) + 1;
          return tx.listingMedia.create({ data: { listingId: listing.id, storageKey, fileUrl, mediaType, isPrimary, displayOrder } });
        });
        return presentMedia(created);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ListingServiceError(409, "MEDIA_ALREADY_CONFIRMED", "This upload has already been attached.");
        throw error;
      }
    },

    async reorderListingMedia(clerkUserId: string, listingId: string, body: unknown) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      const rawItems = body && typeof body === "object" ? (body as Record<string, unknown>).items : undefined;
      const items = Array.isArray(rawItems) ? rawItems.map((item) => item && typeof item === "object" ? item as Record<string, unknown> : {}) : [];
      const valid = Array.isArray(rawItems) && rawItems.length > 0 && rawItems.length <= MAX_MEDIA_PER_LISTING && items.every((item) =>
        typeof item.id === "string" && Number.isInteger(item.displayOrder) && (item.displayOrder as number) >= 0 && (item.isPrimary === undefined || typeof item.isPrimary === "boolean"));
      const ids = items.map((item) => item.id as string);
      if (!valid || new Set(ids).size !== ids.length) throw new ListingServiceError(400, "VALIDATION_ERROR", "Provide each media item once with a non-negative whole-number displayOrder.");
      const requestedPrimary = items.filter((item) => item.isPrimary === true);
      if (requestedPrimary.length > 1) throw new ListingServiceError(400, "VALIDATION_ERROR", "Only one image can be the cover.");

      const media = await database.$transaction(async (tx) => {
        await lockListing(tx, listing.id);
        const existing = await tx.listingMedia.findMany({ where: { listingId: listing.id }, ...mediaOrder });
        const byId = new Map(existing.map((item) => [item.id, item]));
        if (ids.length !== existing.length || ids.some((id) => !byId.has(id))) throw new ListingServiceError(400, "VALIDATION_ERROR", "The reorder request must include every media item of this listing exactly once.");
        const primaryRequest = requestedPrimary[0] ? byId.get(requestedPrimary[0].id as string) : undefined;
        if (primaryRequest && primaryRequest.mediaType !== MediaType.IMAGE) throw new ListingServiceError(400, "VALIDATION_ERROR", "A video cannot be the cover image.");
        const ordered = [...items].sort((a, b) => (a.displayOrder as number) - (b.displayOrder as number)).map((item) => byId.get(item.id as string) as ListingMedia);
        const unsetIds = new Set(items.filter((item) => item.isPrimary === false).map((item) => item.id as string));
        const currentCover = existing.find((item) => item.isPrimary && item.mediaType === MediaType.IMAGE && !unsetIds.has(item.id));
        await normalizeMedia(tx, ordered, primaryRequest?.id ?? currentCover?.id ?? null);
        return tx.listingMedia.findMany({ where: { listingId: listing.id }, ...mediaOrder });
      });
      return Promise.all(media.map(presentMedia));
    },

    async deleteListingMedia(clerkUserId: string, listingId: string, mediaId: string) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      if (!uuidPattern.test(mediaId)) throw new ListingServiceError(404, "MEDIA_NOT_FOUND", "Media item not found.");
      const { deleted, media } = await database.$transaction(async (tx) => {
        await lockListing(tx, listing.id);
        const target = await tx.listingMedia.findFirst({ where: { id: mediaId, listingId: listing.id } });
        if (!target) throw new ListingServiceError(404, "MEDIA_NOT_FOUND", "Media item not found.");
        await tx.listingMedia.delete({ where: { id: target.id } });
        const remaining = await tx.listingMedia.findMany({ where: { listingId: listing.id }, ...mediaOrder });
        const cover = remaining.find((item) => item.isPrimary && item.mediaType === MediaType.IMAGE);
        await normalizeMedia(tx, remaining, cover?.id ?? null);
        return { deleted: target, media: await tx.listingMedia.findMany({ where: { listingId: listing.id }, ...mediaOrder }) };
      });
      // The database row is authoritative; a failed object delete leaves an orphan to clean up later rather than failing the request.
      try {
        await storage.deleteObject(deleted.storageKey);
      } catch (error) {
        console.error(`[LISTINGS] MEDIA_OBJECT_DELETE_FAILED for ${deleted.storageKey}:`, error instanceof MediaStorageNotConfiguredError ? error.message : error);
      }
      return Promise.all(media.map(presentMedia));
    },
  };
}

export const listingsService = createListingsService();
