import { ListingType, UserRole, VisitStatus } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { ListingServiceError } from "../../core/errors";
import { isUuid } from "../../core/uuid";

/** A visit in one of these states has been approved by the owner. */
export const ADDRESS_VISIT_STATUSES: VisitStatus[] = [
  VisitStatus.APPROVED,
  VisitStatus.RESCHEDULE_REQUESTED,
  VisitStatus.COMPLETED,
];

/** The street address of a home, or null when this person may not see it yet. */
export async function streetAddressFor(
  database: PrismaClient,
  clerkUserId: string,
  listingId: string,
) {
  const listing = isUuid(listingId)
    ? await database.listing.findUnique({
        where: { id: listingId },
        select: {
          address: true,
          listingType: true,
          provider: { select: { userId: true } },
        },
      })
    : null;
  if (!listing || listing.listingType !== ListingType.LONG_TERM)
    throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
  const user = await database.user.findUnique({
    where: { clerkUserId },
    select: { id: true, isActive: true, roles: { select: { role: true } } },
  });
  if (!user?.isActive) return { address: null };
  const allowed =
    listing.provider.userId === user.id ||
    user.roles.some(({ role }) => role === UserRole.ADMIN) ||
    (await hasApprovedVisit(database, user.id, listingId)) ||
    (await hasSharedContacts(database, user.id, listingId));
  return { address: allowed ? listing.address : null };
}

async function hasApprovedVisit(database: PrismaClient, customerId: string, listingId: string) {
  const visit = await database.propertyVisit.findFirst({
    where: { customerId, status: { in: ADDRESS_VISIT_STATUSES }, inquiry: { listingId } },
    select: { id: true },
  });
  return visit !== null;
}

async function hasSharedContacts(database: PrismaClient, guestId: string, listingId: string) {
  const share = await database.contactShare.findFirst({
    where: { accepted: true, conversation: { guestId, listingId } },
    select: { id: true },
  });
  return share !== null;
}
