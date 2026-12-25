import {
  ApiError,
  API_BASE_URL,
  apiRequest,
  jsonBody,
  type FieldIssue,
  type Pagination,
} from "../../shared/api/client";

export type ListingType = "LONG_TERM" | "SHORT_TERM" | "EXPERIENCE";
export type ListingStatus = "DRAFT" | "PENDING_REVIEW" | "PUBLISHED" | "REJECTED" | "ARCHIVED";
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
};

/** Request body for creating/updating a short-term listing. Numeric inputs may be sent as strings; the API validates them. */
export type ShortTermListingPayload = {
  title: string;
  description: string;
  address: string;
  city: string;
  area: string | null;
  /** Exact map position; the public only ever sees an approximate one. Null means no pin on the map. */
  latitude: string | null;
  longitude: string | null;
  price: string;
  category: ShortTermCategory;
  pricingUnit: PricingUnit;
  sessionDurationMinutes: string | null;
  capacity: string;
  durationUnit: DurationUnit;
  minimumDuration: string;
  maximumDuration: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  rules: string[];
  cancellationPolicy: string | null;
  extraCharges: Array<{
    name: string;
    amount: string;
    chargeType: ExtraChargeType;
    isMandatory: boolean;
  }>;
  amenityIds: string[];
  /** Optional https link to a cover photo, stored as the listing's primary ListingMedia image; null removes it. */
  coverPhotoUrl: string | null;
};

export type ExperiencePayload = Omit<
  ExperienceDetails,
  "durationMinutes" | "cutoffMinutes" | "maxGuests" | "itinerary" | "meetingPoint"
> & {
  title: string;
  description: string;
  address: string;
  city: string;
  area: string;
  latitude: string;
  longitude: string;
  price: string;
  durationMinutes: string;
  cutoffMinutes: string;
  maxGuests: string;
  itinerary: Array<{ title: string; minutes: string; text: string }>;
  meetingPoint: string;
  coverPhotoUrl: string | null;
};

export type LongTermListingPayload = {
  title: string;
  description: string;
  propertyType: string;
  address: string;
  city: string;
  area: string;
  latitude: string | number;
  longitude: string | number;
  price: string;
  bedrooms: number;
  bathrooms: number;
  floorAreaSqft: string;
  furnished: boolean;
  availableFrom: string;
  floorNumber: number | null;
  minimumLeaseMonths: number | null;
  securityDeposit: string | null;
};

export type PriceCoachRequest =
  | {
      listingType: "LONG_TERM";
      propertyType: string;
      city: string;
      area?: string;
      currentPrice?: number;
      bedrooms?: number;
      floorAreaSqft?: number;
    }
  | {
      listingType: "SHORT_TERM";
      city: string;
      area?: string;
      currentPrice?: number;
      category: ShortTermCategory;
      pricingUnit: PricingUnit;
      durationUnit: DurationUnit;
      sessionDurationMinutes?: number;
      capacity?: number;
    };

type PriceCoachResultBase = {
  comparableCount: number;
  locationScope: "AREA" | "CITY";
  basis: string[];
  unit: string;
};

export type PriceCoachResult =
  | (PriceCoachResultBase & {
      sufficientData: false;
      lowerTypicalPrice: null;
      medianPrice: null;
      upperTypicalPrice: null;
      currentPriceDeltaPercent: null;
      insight: null;
    })
  | (PriceCoachResultBase & {
      sufficientData: true;
      lowerTypicalPrice: number;
      medianPrice: number;
      upperTypicalPrice: number;
      currentPriceDeltaPercent: number | null;
      insight: string;
    });

export type ListingPage = { data: Listing[]; pagination: Pagination };

export type MediaPresignResult = {
  uploadUrl: string;
  storageKey: string;
  fileUrl: string;
  mediaType: MediaKind;
  expiresInSeconds: number;
};

// One price-unit rule for every screen: "/ month" for long-term, else the short-term pricing unit.
export { priceSuffix as priceUnit } from "./listing-format";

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

// ---- Public reads ----

// Listing reads are never cached: a cached copy (kept on disk in .next/cache, even across restarts)
// hid newly added photos and provider edits until a second reload.
export async function getListings(query = ""): Promise<Listing[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error("LISTINGS_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing[] };
  return body.data;
}

/** Unified search: forwards the filter query string and returns one page of results with totals. */
export async function searchListings(query = ""): Promise<ListingPage> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${query}`, { cache: "no-store" });
  const body = (await response.json().catch(() => null)) as
    | { success: true; data: Listing[]; pagination: Pagination }
    | { success: false; error?: { code?: string; message?: string; details?: FieldIssue[] } }
    | null;
  if (!response.ok || !body || body.success !== true) {
    const error = body && body.success === false ? body.error : undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "LISTINGS_UNAVAILABLE",
      error?.message ?? "Listings are temporarily unavailable.",
      error?.details ?? [],
    );
  }
  return { data: body.data, pagination: body.pagination };
}

export async function getListing(id: string): Promise<Listing | null> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("LISTING_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing };
  return body.data;
}

/** Map search: the API pages results (20 by default), so the map asks for the 50-result maximum it used before. */
export async function getMapListings(query = ""): Promise<Listing[]> {
  const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  if (!params.has("limit")) params.set("limit", "50");
  const response = await fetch(`${API_BASE_URL}/api/v1/listings?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error("LISTINGS_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing[] };
  return body.data;
}

export function getAmenities(): Promise<Amenity[]> {
  return apiRequest<Amenity[]>("/api/v1/amenities", null);
}

export function getPriceCoachAdvice(
  token: string,
  input: PriceCoachRequest,
): Promise<PriceCoachResult> {
  return apiRequest<PriceCoachResult>("/api/v1/listings/price-coach", token, {
    method: "POST",
    body: jsonBody(input),
  });
}

// Short-term venues and stays (Module 1)

export function getProviderListings(token: string): Promise<Listing[]> {
  return apiRequest<Listing[]>("/api/v1/provider/listings", token);
}

export function getProviderListing(token: string, id: string): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/provider/listings/${encodeURIComponent(id)}`, token);
}

export function createShortTermListing(
  token: string,
  payload: ShortTermListingPayload,
  status: "DRAFT" | "PENDING_REVIEW",
): Promise<Listing> {
  return apiRequest<Listing>("/api/v1/provider/listings/short-term", token, {
    method: "POST",
    body: jsonBody({ ...payload, status }),
  });
}

export function updateShortTermListing(
  token: string,
  id: string,
  changes: Partial<ShortTermListingPayload> & { status?: "DRAFT" | "PENDING_REVIEW" | "ARCHIVED" },
): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/provider/listings/${encodeURIComponent(id)}`, token, {
    method: "PATCH",
    body: jsonBody(changes),
  });
}

export function createExperience(
  token: string,
  payload: ExperiencePayload,
  status: "DRAFT" | "PENDING_REVIEW",
): Promise<Listing> {
  return apiRequest<Listing>("/api/v1/provider/listings/experience", token, {
    method: "POST",
    body: jsonBody({ ...payload, status }),
  });
}

export function updateExperience(
  token: string,
  id: string,
  changes: Partial<ExperiencePayload> & { status?: "DRAFT" | "PENDING_REVIEW" | "ARCHIVED" },
): Promise<Listing> {
  return apiRequest<Listing>(
    `/api/v1/provider/listings/${encodeURIComponent(id)}/experience`,
    token,
    { method: "PATCH", body: jsonBody(changes) },
  );
}

// Long-term rentals and media

export function getMyListings(token: string): Promise<Listing[]> {
  return apiRequest<Listing[]>("/api/v1/listings/me", token);
}

export function createLongTermListing(
  token: string,
  data: LongTermListingPayload,
): Promise<Listing> {
  return apiRequest<Listing>("/api/v1/listings", token, { method: "POST", body: jsonBody(data) });
}

export function updateLongTermListing(
  token: string,
  id: string,
  data: LongTermListingPayload,
): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/listings/${encodeURIComponent(id)}`, token, {
    method: "PATCH",
    body: jsonBody(data),
  });
}

/** Sends a DRAFT or REJECTED long-term listing to admin review (status becomes PENDING_REVIEW). */
export function submitLongTermListingForReview(token: string, id: string): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/listings/${encodeURIComponent(id)}/submit`, token, {
    method: "POST",
  });
}

export type DescriptionTone = "professional" | "family" | "student";
export type DescriptionLanguage = "en" | "bn";
/** Listing context sent to the AI description generator; blank fields are simply left out of the prompt. */
export type GenerateDescriptionPayload = {
  title?: string;
  propertyType?: string;
  city?: string;
  area?: string;
  streetAddress?: string;
  monthlyRent?: number;
  bedrooms?: number;
  bathrooms?: number;
  floorAreaSqFt?: number;
  floorNumber?: number;
  minimumLeaseMonths?: number;
  securityDeposit?: number;
  furnished?: boolean;
  availableFrom?: string;
  tone: DescriptionTone;
  outputLanguage: DescriptionLanguage;
  highlights?: string;
};

export function generateListingDescription(
  token: string,
  data: GenerateDescriptionPayload,
): Promise<{ description: string }> {
  return apiRequest<{ description: string }>("/api/v1/listings/generate-description", token, {
    method: "POST",
    body: jsonBody(data),
  });
}

const mediaPath = (id: string) => `/api/v1/listings/${encodeURIComponent(id)}/media`;

export function presignListingMedia(
  token: string,
  listingId: string,
  file: { fileName: string; contentType: string; sizeBytes: number },
): Promise<MediaPresignResult> {
  return apiRequest<MediaPresignResult>(`${mediaPath(listingId)}/presign`, token, {
    method: "POST",
    body: jsonBody(file),
  });
}

export function confirmListingMedia(
  token: string,
  listingId: string,
  data: { storageKey: string; fileUrl: string; mediaType: MediaKind; isPrimary?: boolean },
): Promise<ListingMediaItem> {
  return apiRequest<ListingMediaItem>(mediaPath(listingId), token, {
    method: "POST",
    body: jsonBody(data),
  });
}

export async function reorderListingMedia(
  token: string,
  listingId: string,
  items: Array<{ id: string; displayOrder: number; isPrimary?: boolean }>,
): Promise<ListingMediaItem[]> {
  return (
    await apiRequest<{ media: ListingMediaItem[] }>(`${mediaPath(listingId)}/reorder`, token, {
      method: "PATCH",
      body: jsonBody({ items }),
    })
  ).media;
}

export async function deleteListingMedia(
  token: string,
  listingId: string,
  mediaId: string,
): Promise<ListingMediaItem[]> {
  return (
    await apiRequest<{ media: ListingMediaItem[] }>(
      `${mediaPath(listingId)}/${encodeURIComponent(mediaId)}`,
      token,
      { method: "DELETE" },
    )
  ).media;
}

/** Direct browser-to-storage (Tigris or R2) PUT using the presigned URL; XHR is used because fetch cannot report upload progress. */
export function uploadFileToStorage(
  uploadUrl: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      // S3-compatible stores (R2, Tigris) explain rejections in an XML body: <Code>SignatureDoesNotMatch</Code><Message>…</Message>.
      const tag = (name: string) =>
        xhr.responseText.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];
      const code = tag("Code"),
        detail = tag("Message");
      reject(
        new ApiError(
          xhr.status,
          "STORAGE_UPLOAD_FAILED",
          `Cloud storage rejected the upload (${xhr.status}${code ? ` ${code}` : ""})${detail ? `: ${detail}` : "."}`,
        ),
      );
    };
    xhr.onerror = () =>
      reject(
        new ApiError(
          0,
          "STORAGE_UPLOAD_FAILED",
          "The file could not reach cloud storage. Check the storage bucket's CORS policy and your connection.",
        ),
      );
    xhr.send(file);
  });
}
