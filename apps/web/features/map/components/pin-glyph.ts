import { type Listing } from "@/features/listings/listings.types";
import type { IconName } from "@/shared/ui/icons/icon-paths";

// Kept apart from price-pin.ts, which loads Leaflet and so can only run in a browser.
/** One icon per kind of place, matching the discovery tiles: home, experience, stay, venue. */
export function pinGlyph(listing: Pick<Listing, "listingType" | "shortTermDetails">): IconName {
  if (listing.listingType === "LONG_TERM") return "home";
  if (listing.listingType === "EXPERIENCE") return "spark";
  const category = listing.shortTermDetails?.category;
  return category === "SHORT_STAY_FLAT" || category === "RESORT" ? "stay" : "venue";
}
