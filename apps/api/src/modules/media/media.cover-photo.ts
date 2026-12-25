import { randomUUID } from "node:crypto";

/**
 * Optional "Cover photo URL" for short-term listings, stored as an ordinary `ListingMedia` row
 * (no schema change): mediaType IMAGE, isPrimary true, displayOrder 0.
 *
 * URL covers use a `storageKey` under `external/<listingId>/`, so they are never confused with
 * files uploaded to R2 (`listings/<listingId>/…`) or demo seed photos (`seed/<listingId>/…`).
 * Changing or clearing the URL only ever touches these external rows; uploaded files are kept.
 *
 * This module is pure (no database or framework imports) so its rules are unit-tested directly.
 */

export const COVER_PHOTO_FIELD = "coverPhotoUrl";
export const EXTERNAL_COVER_PREFIX = "external/";
export const MAX_COVER_URL_LENGTH = 2048;

export function externalCoverKey(listingId: string): string {
  return `${EXTERNAL_COVER_PREFIX}${listingId}/cover-${randomUUID()}`;
}

export function isExternalCover(storageKey: string): boolean {
  return storageKey.startsWith(EXTERNAL_COVER_PREFIX);
}

/**
 * `undefined` = field absent (leave the cover alone); `null` = remove the URL cover; a string = set it.
 * Only absolute https URLs without embedded credentials are accepted. The image is loaded by the
 * viewer's browser (never fetched by the server), and listings are reviewed before publishing.
 */
export function parseCoverPhotoUrl(value: unknown): {
  value: string | null | undefined;
  issue?: string;
} {
  if (value === undefined) return { value: undefined };
  if (value === null) return { value: null };
  if (typeof value !== "string")
    return { value: undefined, issue: "Cover photo URL must be text." };
  const text = value.trim();
  if (text === "") return { value: null };
  if (text.length > MAX_COVER_URL_LENGTH)
    return {
      value: undefined,
      issue: `Cover photo URL must be ${MAX_COVER_URL_LENGTH} characters or fewer.`,
    };
  if (/\s/.test(text)) return { value: undefined, issue: "Cover photo URL cannot contain spaces." };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { value: undefined, issue: "Enter a full image link starting with https://." };
  }
  if (url.protocol !== "https:")
    return { value: undefined, issue: "Cover photo URL must start with https://." };
  if (url.username || url.password)
    return { value: undefined, issue: "Cover photo URL cannot contain a username or password." };
  return { value: url.toString() };
}

export type MediaRow = {
  id: string;
  storageKey: string;
  fileUrl: string | null;
  mediaType: string;
  isPrimary: boolean;
  displayOrder: number;
};

export type CoverPhotoPlan =
  | { kind: "none" }
  /** Point the existing URL cover at a new address. */
  | { kind: "update"; id: string; fileUrl: string }
  /** Add a new URL cover at displayOrder 0: un-flag current covers and move every row back one place. */
  | { kind: "create"; fileUrl: string; unsetPrimaryIds: string[]; shiftIds: string[] }
  /** Remove URL covers; if the cover went with them, promote the first remaining image. */
  | { kind: "remove"; ids: string[]; promoteId: string | null };

export function planCoverPhoto(existing: MediaRow[], url: string | null): CoverPhotoPlan {
  const ordered = [...existing].sort((a, b) => a.displayOrder - b.displayOrder);
  const cover = ordered.find((row) => row.isPrimary && row.mediaType === "IMAGE");

  if (url === null) {
    const external = ordered.filter((row) => isExternalCover(row.storageKey));
    if (external.length === 0) return { kind: "none" };
    const removedIds = new Set(external.map((row) => row.id));
    const coverRemoved = !cover || removedIds.has(cover.id);
    const promote = coverRemoved
      ? ordered.find((row) => !removedIds.has(row.id) && row.mediaType === "IMAGE")
      : undefined;
    return { kind: "remove", ids: [...removedIds], promoteId: promote?.id ?? null };
  }

  if (cover?.fileUrl === url) return { kind: "none" };
  if (cover && isExternalCover(cover.storageKey))
    return { kind: "update", id: cover.id, fileUrl: url };
  return {
    kind: "create",
    fileUrl: url,
    unsetPrimaryIds: ordered.filter((row) => row.isPrimary).map((row) => row.id),
    shiftIds: ordered.map((row) => row.id),
  };
}
