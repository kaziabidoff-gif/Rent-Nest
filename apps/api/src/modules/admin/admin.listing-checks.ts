import { HIDDEN } from "../../core/contact-filter";
import { findMisconduct } from "../../core/misconduct";

/** The one thing an admin should look at first. These are fixed rules, not a judgement about the listing. */
export type ListingCheck = "PAYMENT" | "CONTACT" | "FEW_PHOTOS" | "NO_MAP_POINT" | "FINE";

export const ENOUGH_PHOTOS = 3;

type CheckedListing = {
  title: string;
  description: string;
  photos: number;
  hasMapPoint: boolean;
};

export function checkListing(listing: CheckedListing): ListingCheck {
  const text = `${listing.title} ${listing.description}`;
  if (findMisconduct(text).includes("PAY_OUTSIDE")) return "PAYMENT";
  if (text.includes(HIDDEN)) return "CONTACT";
  if (listing.photos < ENOUGH_PHOTOS) return "FEW_PHOTOS";
  if (!listing.hasMapPoint) return "NO_MAP_POINT";
  return "FINE";
}
