import {
  type ListingType,
  type ListingStatus,
  type ShortTermCategory,
  type ExperienceCategory,
  type PricingUnit,
  type DurationUnit,
  type ExtraChargeType,
  type ListingMediaItem,
  type Listing,
} from "./listings.types";

export const CATEGORY_LABELS: Record<ShortTermCategory, string> = {
  RESORT: "Resort",
  SPORTS_TURF: "Sports field / turf",
  SHORT_STAY_FLAT: "Short-stay flat",
  MOVIE_THEATER: "Movie theater",
  GAMING_ZONE: "Gaming zone",
  PARTY_HALL: "Party hall",
  PRIVATE_DINING: "Private dining space",
};

export const EXPERIENCE_CATEGORY_LABELS: Record<ExperienceCategory, string> = {
  FOOD: "Food",
  CULTURE: "Culture and history",
  NATURE: "Nature",
  ADVENTURE: "Adventure",
  WATER: "On the water",
  CRAFT: "Craft and art",
  WELLNESS: "Wellness",
  NIGHTLIFE: "Evening",
  OTHER: "Other",
};

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  LONG_TERM: "Long-term",
  SHORT_TERM: "Short-term",
  EXPERIENCE: "Experience",
};
export const PRICING_UNIT_LABELS: Record<PricingUnit, string> = {
  HOUR: "Per hour",
  SESSION: "Per session",
  DAY: "Per day",
};
export const DURATION_UNIT_LABELS: Record<DurationUnit, string> = {
  HOUR: "Hours",
  DAY: "Days",
  NIGHT: "Nights",
};
export const CHARGE_TYPE_LABELS: Record<ExtraChargeType, string> = {
  FLAT: "Flat fee",
  PER_HOUR: "Per hour",
  PER_PERSON: "Per person",
};
/** Mirrors the API rule: bookings may last at most 2 days. */
export const MAX_DURATION_BY_UNIT: Record<DurationUnit, number> = { HOUR: 48, DAY: 2, NIGHT: 2 };

/** Mirrors the API rule: how the price is charged must match how the booking is measured. */
export const DURATION_UNITS_BY_PRICING_UNIT: Record<PricingUnit, readonly DurationUnit[]> = {
  HOUR: ["HOUR"],
  SESSION: ["HOUR"],
  DAY: ["DAY", "NIGHT"],
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  DRAFT: "Draft",
  PENDING_REVIEW: "Pending review",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  ARCHIVED: "Archived",
  RENTED: "Rented",
  TAKEN_DOWN: "Taken down",
  UNCONFIRMED: "Not confirmed",
  HIDDEN: "Hidden by an admin",
};

const PRICE_SUFFIX: Record<PricingUnit, string> = {
  HOUR: "/ hour",
  SESSION: "/ session",
  DAY: "/ day",
};
const CHARGE_SUFFIX: Record<ExtraChargeType, string> = {
  FLAT: "",
  PER_HOUR: "/ hour",
  PER_PERSON: "/ person",
};

export function formatMoney(amount: number): string {
  return `৳${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** "/ month" for long-term rentals, "/ person" for experiences, otherwise the short-term pricing unit. */
export function priceSuffix(listing: Pick<Listing, "listingType" | "shortTermDetails">): string {
  if (listing.listingType === "SHORT_TERM" && listing.shortTermDetails)
    return PRICE_SUFFIX[listing.shortTermDetails.pricingUnit];
  return listing.listingType === "EXPERIENCE" ? "/ person" : "/ month";
}

export function chargeSuffix(type: ExtraChargeType): string {
  return CHARGE_SUFFIX[type];
}

function plural(count: number, unit: DurationUnit): string {
  const word = unit.toLowerCase();
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function durationRange(
  unit: DurationUnit,
  minimum: number | null,
  maximum: number | null,
): string {
  if (minimum && maximum)
    return minimum === maximum ? plural(maximum, unit) : `${minimum}–${plural(maximum, unit)}`;
  if (maximum) return `Up to ${plural(maximum, unit)}`;
  if (minimum) return `At least ${plural(minimum, unit)}`;
  return "Flexible";
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

const SHORT_SUFFIX: Record<PricingUnit, string> = { HOUR: "/hr", SESSION: "/session", DAY: "/day" };

/** Compact price for map pins: ৳12k (monthly rent) or ৳850/hr (short-term). */
export function shortPrice(
  listing: Pick<Listing, "price" | "listingType" | "shortTermDetails">,
): string {
  const amount = listing.price;
  const text =
    amount >= 1000 ? `${Number((amount / 1000).toFixed(1))}k` : String(Math.round(amount));
  const suffix =
    listing.listingType === "SHORT_TERM" && listing.shortTermDetails
      ? SHORT_SUFFIX[listing.shortTermDetails.pricingUnit]
      : listing.listingType === "EXPERIENCE"
        ? "/person"
        : "";
  return `৳${text}${suffix}`;
}

/** Cover image for cards, popups and galleries: the flagged primary image, else the first image. */
export function coverImageUrl(media: ListingMediaItem[] | undefined): string | null {
  const list = media ?? [];
  return (
    list.find((m) => m.isPrimary && m.mediaType === "IMAGE")?.fileUrl ??
    list.find((m) => m.mediaType === "IMAGE")?.fileUrl ??
    null
  );
}

export function formatLocation(listing: Pick<Listing, "area" | "city">): string {
  return listing.area ? `${listing.area}, ${listing.city}` : listing.city;
}
