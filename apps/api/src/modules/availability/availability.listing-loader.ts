import type { PrismaClient } from "@prisma/client";
import { AvailabilityError } from "./availability.errors";
import {
  modeForExperience,
  modeForShortTerm,
  visitMode,
  type ListingMode,
} from "./availability.listing-mode";
import { hasAnyHours, weeklyWindows, type WeeklyWindows } from "./availability.rules";

const listingInclude = {
  shortTermDetails: true,
  experienceDetails: true,
  provider: { select: { userId: true, verificationStatus: true } },
  availabilityRules: true,
} as const;

export async function loadPublishedListing(db: PrismaClient, listingId: string) {
  const listing = await db.listing.findFirst({
    where: { id: listingId, status: "PUBLISHED" },
    include: listingInclude,
  });
  if (!listing) throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
  let mode: ListingMode;
  if (listing.listingType === "SHORT_TERM") {
    if (!listing.shortTermDetails)
      throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
    mode = modeForShortTerm(listing.shortTermDetails);
  } else if (listing.listingType === "EXPERIENCE") {
    if (!listing.experienceDetails)
      throw new AvailabilityError(404, "LISTING_NOT_FOUND", "Listing not found.");
    mode = modeForExperience(listing.experienceDetails);
  } else mode = visitMode;
  return { listing, mode, weekly: weeklyWindows(listing.availabilityRules) };
}

export type LoadedListing = Awaited<ReturnType<typeof loadPublishedListing>>["listing"];

/** Experiences stop taking guests some time before the start, so "now" moves forward by that much for them. */
export const bookableFrom = (listing: LoadedListing, now: Date) =>
  new Date(now.getTime() + (listing.experienceDetails?.cutoffMinutes ?? 0) * 60_000);

export function readiness(
  listing: { provider: { verificationStatus: string } },
  weekly: WeeklyWindows,
) {
  if (listing.provider.verificationStatus !== "VERIFIED")
    return { open: false, reason: "PROVIDER_NOT_VERIFIED" as const };
  if (!hasAnyHours(weekly)) return { open: false, reason: "NO_HOURS" as const };
  return { open: true, reason: null };
}
