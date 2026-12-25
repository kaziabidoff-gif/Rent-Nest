import { randomUUID } from "node:crypto";
import { ListingStatus, MediaType, Prisma } from "@prisma/client";
import type { ListingMedia, PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../../core/errors";
import { isUuid } from "../../core/uuid";
import { requireProvider } from "../listings/listings.provider";
import { isApproved, tidyChange } from "../listings/listings.changes";
import { createMediaPresenter } from "./media.presenter";
import {
  MAX_MEDIA_PER_LISTING,
  MAX_VIDEOS_PER_LISTING,
  PRESIGNED_UPLOAD_TTL_SECONDS,
  MediaStorageNotConfiguredError,
  mediaRuleFor,
  r2Storage,
  sanitizeFileName,
  validateMediaUpload,
  type MediaStorage,
} from "./media.storage";

const mediaOrder = { orderBy: [{ displayOrder: "asc" as const }, { createdAt: "asc" as const }] };

function storageUnavailable(): never {
  throw new ListingServiceError(
    503,
    "MEDIA_STORAGE_NOT_CONFIGURED",
    "Media uploads are unavailable because media storage is not configured on the API server.",
  );
}

/** Serializes concurrent media changes for one listing so quotas, ordering and the cover stay consistent. */
async function lockListing(tx: Prisma.TransactionClient, listingId: string) {
  await tx.$queryRaw`SELECT id FROM listings WHERE id = ${listingId}::uuid FOR UPDATE`;
}

function assertMediaQuota(media: Array<Pick<ListingMedia, "mediaType">>, mediaType: MediaType) {
  if (media.length >= MAX_MEDIA_PER_LISTING)
    throw new ListingServiceError(
      409,
      "MEDIA_LIMIT_REACHED",
      `A listing can have at most ${MAX_MEDIA_PER_LISTING} photos and videos.`,
    );
  if (
    mediaType === MediaType.VIDEO &&
    media.filter((item) => item.mediaType === MediaType.VIDEO).length >= MAX_VIDEOS_PER_LISTING
  ) {
    throw new ListingServiceError(
      409,
      "VIDEO_LIMIT_REACHED",
      `A listing can have at most ${MAX_VIDEOS_PER_LISTING} videos.`,
    );
  }
}

/** Rewrites displayOrder as 0..n-1 and guarantees exactly one IMAGE cover when any image exists. */
async function normalizeMedia(
  tx: Prisma.TransactionClient,
  ordered: ListingMedia[],
  primaryId: string | null,
) {
  const coverId =
    primaryId ?? ordered.find((item) => item.mediaType === MediaType.IMAGE)?.id ?? null;
  for (const [index, item] of ordered.entries()) {
    const isPrimary = item.id === coverId;
    if (item.displayOrder !== index || item.isPrimary !== isPrimary) {
      await tx.listingMedia.update({
        where: { id: item.id },
        data: { displayOrder: index, isPrimary },
      });
    }
  }
}

export function createListingMediaService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  async function requireEditableListing(clerkUserId: string, listingId: string) {
    const provider = await requireProvider(database, clerkUserId);
    const listing = isUuid(listingId)
      ? await database.listing.findUnique({ where: { id: listingId } })
      : null;
    if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
    if (listing.providerId !== provider.id)
      throw new ListingServiceError(403, "FORBIDDEN", "You do not own this listing.");
    const liveHome = listing.listingType === "LONG_TERM" && isApproved(listing.status);
    if (
      listing.archivedAt ||
      (!liveHome &&
        listing.status !== ListingStatus.DRAFT &&
        listing.status !== ListingStatus.REJECTED)
    ) {
      throw new ListingServiceError(
        409,
        "LISTING_NOT_EDITABLE",
        "Photos and videos cannot be changed on this listing right now.",
      );
    }
    return listing;
  }

  const { presentMedia } = createMediaPresenter(storage);

  return {
    async createMediaPresignedUpload(clerkUserId: string, listingId: string, body: unknown) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      const result = validateMediaUpload(body);
      if (!result.data)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "The selected file cannot be uploaded.",
          result.errors,
        );
      const input = result.data;
      assertMediaQuota(
        await database.listingMedia.findMany({
          where: { listingId: listing.id },
          select: { mediaType: true },
        }),
        input.mediaType,
      );
      if (!storage.isConfigured()) storageUnavailable();
      const storageKey = `listings/${listing.id}/${randomUUID()}-${sanitizeFileName(input.fileName, input.extension)}`;
      try {
        const uploadUrl = await storage.createPresignedPutUrl(
          storageKey,
          input.contentType,
          input.sizeBytes,
          PRESIGNED_UPLOAD_TTL_SECONDS,
        );
        // For a private bucket the returned fileUrl is a signed preview URL; it is not what gets stored.
        const fileUrl =
          storage.publicUrlFor(storageKey) ??
          (await storage.createPresignedDownloadUrl(storageKey));
        return {
          uploadUrl,
          storageKey,
          fileUrl,
          mediaType: input.mediaType,
          expiresInSeconds: PRESIGNED_UPLOAD_TTL_SECONDS,
        };
      } catch (error) {
        if (error instanceof MediaStorageNotConfiguredError) storageUnavailable();
        throw error;
      }
    },

    async confirmListingMediaUpload(clerkUserId: string, listingId: string, body: unknown) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      const input = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
      const storageKey = typeof input.storageKey === "string" ? input.storageKey : "";
      const prefix = `listings/${listing.id}/`;
      const errors: Array<{ field: string; message: string }> = [];
      if (
        !storageKey.startsWith(prefix) ||
        !/^[0-9a-f-]{36}-[a-z0-9-]+\.[a-z0-9]+$/.test(storageKey.slice(prefix.length))
      )
        errors.push({
          field: "storageKey",
          message: "The upload key does not belong to this listing.",
        });
      const mediaType =
        input.mediaType === MediaType.IMAGE || input.mediaType === MediaType.VIDEO
          ? input.mediaType
          : undefined;
      if (!mediaType)
        errors.push({ field: "mediaType", message: "Media type must be IMAGE or VIDEO." });
      if (input.isPrimary !== undefined && typeof input.isPrimary !== "boolean")
        errors.push({ field: "isPrimary", message: "isPrimary must be true or false." });
      if (input.isPrimary === true && mediaType === MediaType.VIDEO)
        errors.push({ field: "isPrimary", message: "A video cannot be the cover image." });
      if (errors.length || !mediaType)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "The uploaded file could not be attached.",
          errors,
        );
      if (!storage.isConfigured()) storageUnavailable();

      // The URL is derived on the server. With a public bucket a client-supplied URL must match it exactly;
      // with a private bucket the client's (signed preview) URL is ignored and fileUrl is stored as null.
      const fileUrl = storage.publicUrlFor(storageKey);
      if (fileUrl !== null && input.fileUrl !== fileUrl)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "The uploaded file could not be attached.",
          [{ field: "fileUrl", message: "The file URL does not match the upload key." }],
        );

      // Confirm the object really exists in R2 and matches the declared type and limits.
      const stored = await storage.headObject(storageKey);
      if (!stored)
        throw new ListingServiceError(
          400,
          "MEDIA_NOT_UPLOADED",
          "The file was not found in storage. Upload it before confirming.",
        );
      const rule = mediaRuleFor(stored.contentType);
      if (
        !rule ||
        rule.mediaType !== mediaType ||
        stored.sizeBytes === undefined ||
        stored.sizeBytes > rule.maxBytes
      ) {
        await storage
          .deleteObject(storageKey)
          .catch((error: unknown) => console.error("[LISTINGS] MEDIA_CLEANUP_FAILED:", error));
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "The uploaded file does not match the allowed type or size.",
          [{ field: "storageKey", message: "Uploaded file type or size is not allowed." }],
        );
      }

      try {
        const created = await database.$transaction(async (tx) => {
          await lockListing(tx, listing.id);
          const existing = await tx.listingMedia.findMany({
            where: { listingId: listing.id },
            ...mediaOrder,
          });
          assertMediaQuota(existing, mediaType);
          const hasCover = existing.some(
            (item) => item.isPrimary && item.mediaType === MediaType.IMAGE,
          );
          // A photo added to a live home waits for an admin, so it cannot be the cover yet.
          const isPending = isApproved(listing.status);
          const isPrimary =
            !isPending && mediaType === MediaType.IMAGE && (input.isPrimary === true || !hasCover);
          if (isPrimary)
            await tx.listingMedia.updateMany({
              where: { listingId: listing.id, isPrimary: true },
              data: { isPrimary: false },
            });
          const displayOrder =
            existing.reduce((max, item) => Math.max(max, item.displayOrder), -1) + 1;
          return tx.listingMedia.create({
            data: {
              listingId: listing.id,
              storageKey,
              fileUrl,
              mediaType,
              isPrimary,
              displayOrder,
              isPending,
            },
          });
        });
        return presentMedia(created);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
          throw new ListingServiceError(
            409,
            "MEDIA_ALREADY_CONFIRMED",
            "This upload has already been attached.",
          );
        throw error;
      }
    },

    async reorderListingMedia(clerkUserId: string, listingId: string, body: unknown) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      const rawItems =
        body && typeof body === "object" ? (body as Record<string, unknown>).items : undefined;
      const items = Array.isArray(rawItems)
        ? rawItems.map((item) =>
            item && typeof item === "object" ? (item as Record<string, unknown>) : {},
          )
        : [];
      const valid =
        Array.isArray(rawItems) &&
        rawItems.length > 0 &&
        rawItems.length <= MAX_MEDIA_PER_LISTING &&
        items.every(
          (item) =>
            typeof item.id === "string" &&
            Number.isInteger(item.displayOrder) &&
            (item.displayOrder as number) >= 0 &&
            (item.isPrimary === undefined || typeof item.isPrimary === "boolean"),
        );
      const ids = items.map((item) => item.id as string);
      if (!valid || new Set(ids).size !== ids.length)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "Provide each media item once with a non-negative whole-number displayOrder.",
        );
      const requestedPrimary = items.filter((item) => item.isPrimary === true);
      if (requestedPrimary.length > 1)
        throw new ListingServiceError(400, "VALIDATION_ERROR", "Only one image can be the cover.");

      const media = await database.$transaction(async (tx) => {
        await lockListing(tx, listing.id);
        const existing = await tx.listingMedia.findMany({
          where: { listingId: listing.id },
          ...mediaOrder,
        });
        const byId = new Map(existing.map((item) => [item.id, item]));
        if (ids.length !== existing.length || ids.some((id) => !byId.has(id)))
          throw new ListingServiceError(
            400,
            "VALIDATION_ERROR",
            "The reorder request must include every media item of this listing exactly once.",
          );
        const primaryRequest = requestedPrimary[0]
          ? byId.get(requestedPrimary[0].id as string)
          : undefined;
        if (primaryRequest && primaryRequest.mediaType !== MediaType.IMAGE)
          throw new ListingServiceError(
            400,
            "VALIDATION_ERROR",
            "A video cannot be the cover image.",
          );
        const ordered = [...items]
          .sort((a, b) => (a.displayOrder as number) - (b.displayOrder as number))
          .map((item) => byId.get(item.id as string) as ListingMedia);
        const unsetIds = new Set(
          items.filter((item) => item.isPrimary === false).map((item) => item.id as string),
        );
        const currentCover = existing.find(
          (item) => item.isPrimary && item.mediaType === MediaType.IMAGE && !unsetIds.has(item.id),
        );
        await normalizeMedia(tx, ordered, primaryRequest?.id ?? currentCover?.id ?? null);
        return tx.listingMedia.findMany({ where: { listingId: listing.id }, ...mediaOrder });
      });
      return Promise.all(media.map(presentMedia));
    },

    async deleteListingMedia(clerkUserId: string, listingId: string, mediaId: string) {
      const listing = await requireEditableListing(clerkUserId, listingId);
      if (!isUuid(mediaId))
        throw new ListingServiceError(404, "MEDIA_NOT_FOUND", "Media item not found.");
      const { deleted, media } = await database.$transaction(async (tx) => {
        await lockListing(tx, listing.id);
        const target = await tx.listingMedia.findFirst({
          where: { id: mediaId, listingId: listing.id },
        });
        if (!target) throw new ListingServiceError(404, "MEDIA_NOT_FOUND", "Media item not found.");
        // A photo the public can see stays until an admin agrees to remove it.
        if (isApproved(listing.status) && !target.isPending) {
          await tx.listingChange.upsert({
            where: { listingId: listing.id },
            create: { listingId: listing.id, removedMediaIds: [target.id] },
            update: { removedMediaIds: { push: target.id } },
          });
          return {
            deleted: null,
            media: await tx.listingMedia.findMany({
              where: { listingId: listing.id },
              ...mediaOrder,
            }),
          };
        }
        await tx.listingMedia.delete({ where: { id: target.id } });
        await tidyChange(tx, listing.id);
        const remaining = await tx.listingMedia.findMany({
          where: { listingId: listing.id },
          ...mediaOrder,
        });
        const cover = remaining.find(
          (item) => item.isPrimary && item.mediaType === MediaType.IMAGE,
        );
        await normalizeMedia(tx, remaining, cover?.id ?? null);
        return {
          deleted: target,
          media: await tx.listingMedia.findMany({
            where: { listingId: listing.id },
            ...mediaOrder,
          }),
        };
      });
      // The database row is authoritative; a failed object delete leaves an orphan to clean up later rather than failing the request.
      try {
        if (deleted) await storage.deleteObject(deleted.storageKey);
      } catch (error) {
        console.error(
          `[LISTINGS] MEDIA_OBJECT_DELETE_FAILED for ${deleted?.storageKey}:`,
          error instanceof MediaStorageNotConfiguredError ? error.message : error,
        );
      }
      return Promise.all(media.map(presentMedia));
    },
  };
}
