import { coverImageUrl, formatLocation } from "../listings/listing-format";
import { type Listing } from "../listings/listings.types";
import { CATEGORY_LABELS, formatMoney, priceSuffix } from "../listings/listing-format";
import type { HeroSlideData } from "./components/hero-types";

const MAX_SLIDES = 6;

/**
 * The API has no popularity or rating sort yet, so "featured" means: published listings that have a cover
 * photo first (a slideshow of blank slides is poor), newest first within that, mixing homes and short-term places.
 */
export function pickFeatured(listings: Listing[]): Listing[] {
  const withPhoto = listings.filter((listing) => coverImageUrl(listing.media));
  const rest = listings.filter((listing) => !coverImageUrl(listing.media));
  return [...withPhoto, ...rest].slice(0, MAX_SLIDES);
}

export function toSlide(listing: Listing): HeroSlideData {
  const short = listing.shortTermDetails;
  const long = listing.longTermDetails;
  const facts: string[] = [];
  if (long?.bedrooms != null) facts.push(`${long.bedrooms} bd`);
  if (long?.bathrooms != null) facts.push(`${long.bathrooms} ba`);
  if (long?.floorAreaSqft != null) facts.push(`${long.floorAreaSqft.toLocaleString("en-US")} sqft`);
  if (short) facts.push(`${short.capacity} guests`);
  if (short?.instantBooking) facts.push("Instant booking");
  return {
    id: listing.id,
    title: listing.title,
    place: formatLocation(listing),
    price: `${formatMoney(listing.price)} ${priceSuffix(listing)}`,
    kind: short ? CATEGORY_LABELS[short.category] : listing.propertyType.replaceAll("_", " "),
    facts: facts.slice(0, 3),
    imageUrl: coverImageUrl(listing.media),
    href: `/listings/${listing.id}`,
    icon: short ? "spark" : "home",
  };
}
