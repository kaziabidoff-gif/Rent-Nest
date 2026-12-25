export type ListingType = "LONG_TERM" | "SHORT_TERM" | "EXPERIENCE";

export type ListingStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "PUBLISHED"
  | "REJECTED"
  | "ARCHIVED"
  | "RENTED"
  | "TAKEN_DOWN"
  | "UNCONFIRMED"
  | "HIDDEN";

export type ShortTermCategory =
  | "RESORT"
  | "SPORTS_TURF"
  | "SHORT_STAY_FLAT"
  | "MOVIE_THEATER"
  | "GAMING_ZONE"
  | "PARTY_HALL"
  | "PRIVATE_DINING";

export type ExperienceCategory =
  | "FOOD"
  | "CULTURE"
  | "NATURE"
  | "ADVENTURE"
  | "WATER"
  | "CRAFT"
  | "WELLNESS"
  | "NIGHTLIFE"
  | "OTHER";

export type PricingUnit = "HOUR" | "SESSION" | "DAY";

export type DurationUnit = "HOUR" | "DAY" | "NIGHT";

export type ExtraChargeType = "FLAT" | "PER_HOUR" | "PER_PERSON";

export type MediaKind = "IMAGE" | "VIDEO";

export type ShortTermDetails = {
  category: ShortTermCategory;
  pricingUnit: PricingUnit;
  sessionDurationMinutes: number | null;
  capacity: number;
  durationUnit: DurationUnit;
  minimumDuration: number | null;
  maximumDuration: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  instantBooking: boolean;
  rules: string[];
  cancellationPolicy: string | null;
};

export type ItineraryStep = { title: string; minutes: number; text: string };

/** An activity led by the host; the listing's price is per person. */
export type ExperienceDetails = {
  category: ExperienceCategory;
  durationMinutes: number;
  cutoffMinutes: number;
  maxGuests: number;
  hostStory: string;
  languages: string[];
  included: string[];
  notIncluded: string[];
  whatToBring: string[];
  restrictions: string[];
  itinerary: ItineraryStep[];
  /** Owner and admin responses only. */
  meetingPoint?: string;
};

export type LongTermDetails = {
  bedrooms: number | null;
  bathrooms: number | null;
  floorAreaSqft: number | null;
  floorNumber: number | null;
  furnished: boolean | null;
  availableFrom: string | null;
  minimumLeaseMonths: number | null;
  securityDeposit: number | null;
};

export type ExtraCharge = {
  id: string;
  name: string;
  amount: number;
  chargeType: ExtraChargeType;
  isMandatory: boolean;
};

export type ListingMediaItem = {
  id: string;
  listingId: string;
  fileUrl: string | null;
  mediaType: MediaKind;
  isPrimary: boolean;
  displayOrder: number;
  createdAt: string;
  /** Owner and admin responses only: a new photo the public cannot see until it is approved. */
  isPending?: boolean;
};

/** A live home's new price, address or photos, waiting for an admin. Null means "no change". */
export type PendingChange = {
  price: number | null;
  address: string | null;
  city: string | null;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
  removedMediaIds: string[];
};

/** Alias kept for Module 1 components. */
export type ListingMedia = ListingMediaItem;

export type Amenity = { id: string; name: string; icon: string | null };

/**
 * The unified listing shape returned by every listing endpoint. Money and coordinates are JSON numbers.
 * Public responses carry only the approximate `publicLatitude/publicLongitude`; the exact coordinates
 * and `providerId` are present only in the authenticated owner responses.
 */
export type Listing = {
  id: string;
  title: string;
  description: string;
  listingType: ListingType;
  propertyType: string;
  status: ListingStatus;
  address: string;
  city: string;
  area: string | null;
  providerId?: string;
  latitude?: number | null;
  longitude?: number | null;
  publicLatitude: number | null;
  publicLongitude: number | null;
  price: number;
  currency: string;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  longTermDetails: LongTermDetails | null;
  shortTermDetails: ShortTermDetails | null;
  experienceDetails: ExperienceDetails | null;
  extraCharges: ExtraCharge[];
  media: ListingMediaItem[];
  amenities: Amenity[];
  /** Search results only: the average of published reviews, or null when there are none. */
  rating?: { average: number; count: number } | null;
  /** Search results only: the next open time of an experience. */
  nextSessionAt?: string | null;
  /** True once an admin has checked the host's ID. */
  hostIdChecked?: boolean;
  /** Owner and admin responses only. */
  pendingChange?: PendingChange | null;
  availabilityAskedAt?: string | null;
};
