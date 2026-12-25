import { ListingStatus, Prisma } from "@prisma/client";
import type { Listing } from "@prisma/client";
import { approximateCoordinates } from "./listings.coordinates";

/** An admin has approved these at least once, so the owner may edit them without starting over. */
export const APPROVED_STATUSES: ListingStatus[] = [
  ListingStatus.PUBLISHED,
  ListingStatus.RENTED,
  ListingStatus.TAKEN_DOWN,
  ListingStatus.UNCONFIRMED,
];

export function isApproved(status: ListingStatus) {
  return APPROVED_STATUSES.includes(status);
}

type HeldInput = {
  price: string | number;
  address: string;
  city: string;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
};

const asNumber = (value: unknown) => (value === null ? null : Number(value));

/** The price and address fields that differ from what the public sees. These wait for an admin. */
export function heldFields(current: Listing, next: HeldInput) {
  return {
    price: Number(next.price) === Number(current.price) ? null : next.price,
    address: next.address === current.address ? null : next.address,
    city: next.city === current.city ? null : next.city,
    area: (next.area ?? "") === (current.area ?? "") ? null : (next.area ?? ""),
    latitude: next.latitude === asNumber(current.latitude) ? null : next.latitude,
    longitude: next.longitude === asNumber(current.longitude) ? null : next.longitude,
  };
}

/** Drops the change row once nothing is left to approve. */
export async function tidyChange(transaction: Prisma.TransactionClient, listingId: string) {
  await transaction.listingChange.deleteMany({
    where: {
      listingId,
      price: null,
      address: null,
      city: null,
      area: null,
      latitude: null,
      longitude: null,
      removedMediaIds: { isEmpty: true },
    },
  });
}

/** Listings with something an admin still has to approve. */
export const waitingForApproval: Prisma.ListingWhereInput = {
  OR: [{ pendingChange: { isNot: null } }, { media: { some: { isPending: true } } }],
};

/** Makes the held values the public ones. Returns the storage keys of the removed photos. */
export async function applyChange(transaction: Prisma.TransactionClient, listingId: string) {
  const listing = await transaction.listing.findUniqueOrThrow({
    where: { id: listingId },
    include: { pendingChange: true, media: { orderBy: { displayOrder: "asc" } } },
  });
  const change = listing.pendingChange;
  const removedIds = change?.removedMediaIds ?? [];
  const moved = change !== null && (change.latitude !== null || change.longitude !== null);
  const latitude = asNumber(change?.latitude ?? listing.latitude);
  const longitude = asNumber(change?.longitude ?? listing.longitude);
  await transaction.listing.update({
    where: { id: listingId },
    data: {
      price: change?.price ?? undefined,
      address: change?.address ?? undefined,
      city: change?.city ?? undefined,
      area: change?.area ?? undefined,
      latitude: change?.latitude ?? undefined,
      longitude: change?.longitude ?? undefined,
      ...(moved && latitude !== null && longitude !== null
        ? approximateCoordinates(latitude, longitude)
        : {}),
    },
  });
  await transaction.listingMedia.deleteMany({ where: { listingId, id: { in: removedIds } } });
  await transaction.listingMedia.updateMany({
    where: { listingId, isPending: true },
    data: { isPending: false },
  });
  await ensureCover(transaction, listingId);
  await transaction.listingChange.deleteMany({ where: { listingId } });
  return listing.media
    .filter((item) => removedIds.includes(item.id))
    .map((item) => item.storageKey);
}

/** Forgets the held values. Returns the storage keys of the new photos that are thrown away. */
export async function discardChange(transaction: Prisma.TransactionClient, listingId: string) {
  const added = await transaction.listingMedia.findMany({
    where: { listingId, isPending: true },
    select: { storageKey: true },
  });
  await transaction.listingMedia.deleteMany({ where: { listingId, isPending: true } });
  await transaction.listingChange.deleteMany({ where: { listingId } });
  return added.map((item) => item.storageKey);
}

async function ensureCover(transaction: Prisma.TransactionClient, listingId: string) {
  const images = await transaction.listingMedia.findMany({
    where: { listingId, mediaType: "IMAGE" },
    orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
    take: 1,
  });
  const cover = images[0];
  if (cover && !cover.isPrimary)
    await transaction.listingMedia.update({ where: { id: cover.id }, data: { isPrimary: true } });
}

/** A file that cannot be deleted is only an orphan in storage, so it must not fail the request. */
export async function deleteStoredFiles(
  storage: { deleteObject(key: string): Promise<unknown> },
  keys: string[],
) {
  for (const key of keys)
    await storage.deleteObject(key).catch((error: unknown) => {
      console.error(`[LISTINGS] MEDIA_OBJECT_DELETE_FAILED for ${key}:`, error);
    });
}
