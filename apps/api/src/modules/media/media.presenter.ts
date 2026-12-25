import type { ListingMedia } from "@prisma/client";
import type { MediaStorage } from "./media.storage";
import {
  serializeListing,
  serializeMedia,
  visibleMedia,
  type ListingWithDetails,
  type SerializedListing,
} from "../listings/listings.serializers";

/**
 * Turns stored media into what clients receive. Private buckets (no R2_PUBLIC_BASE_URL) store fileUrl
 * as null, so each response gets a fresh signed GET URL instead. Signing is local (no network call).
 * A signing failure keeps the stored URL rather than failing the read. Every endpoint that returns
 * listings must go through this, or private-bucket media shows up without a URL.
 */
export function createMediaPresenter(storage: MediaStorage) {
  async function presentMedia(media: ListingMedia) {
    const serialized = serializeMedia(media);
    // A stored URL is kept: externally hosted covers (seed/ and external/ keys) are not in the bucket, so signing them would break the image.
    if (media.fileUrl || storage.publicUrlFor(media.storageKey) !== null || !storage.isConfigured())
      return serialized;
    try {
      return { ...serialized, fileUrl: await storage.createPresignedDownloadUrl(media.storageKey) };
    } catch (error) {
      console.error(
        `[LISTINGS] MEDIA_URL_SIGN_FAILED for media ${media.id}:`,
        error instanceof Error ? error.message : error,
      );
      return serialized;
    }
  }

  async function presentListing(
    listing: ListingWithDetails,
    owner = false,
  ): Promise<SerializedListing> {
    return {
      ...serializeListing(listing, owner),
      media: await Promise.all(visibleMedia(listing, owner).map(presentMedia)),
    };
  }

  return { presentMedia, presentListing };
}
