export type ListingType = "LONG_TERM" | "SHORT_TERM";
export type ListingStatus = "DRAFT" | "PENDING_REVIEW" | "PUBLISHED" | "REJECTED" | "ARCHIVED";
export type ShortTermCategory = "RESORT" | "SPORTS_TURF" | "SHORT_STAY_FLAT" | "MOVIE_THEATER" | "GAMING_ZONE" | "PARTY_HALL" | "PRIVATE_DINING";
export type PricingUnit = "HOUR" | "SESSION" | "DAY";
export type DurationUnit = "HOUR" | "DAY" | "NIGHT";
export type ExtraChargeType = "FLAT" | "PER_HOUR" | "PER_PERSON";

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

export type ExtraCharge = { id: string; name: string; amount: number; chargeType: ExtraChargeType; isMandatory: boolean };
export type ListingMedia = { id: string; fileUrl: string | null; mediaType: "IMAGE" | "VIDEO"; isPrimary: boolean; displayOrder: number };
export type Amenity = { id: string; name: string; icon: string | null };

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
  latitude: number | null;
  longitude: number | null;
  price: number;
  currency: string;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  longTermDetails: { bedrooms: number | null; bathrooms: number | null; floorAreaSqft: number | null } | null;
  shortTermDetails: ShortTermDetails | null;
  extraCharges: ExtraCharge[];
  media: ListingMedia[];
  amenities: Amenity[];
};

/** Request body for creating/updating a short-term listing. Numeric inputs may be sent as strings; the API validates them. */
export type ShortTermListingPayload = {
  title: string;
  description: string;
  address: string;
  city: string;
  area: string | null;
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
  extraCharges: Array<{ name: string; amount: string; chargeType: ExtraChargeType; isMandatory: boolean }>;
  amenityIds: string[];
  /** Optional https link to a cover photo, stored as the listing's primary ListingMedia image; null removes it. */
  coverPhotoUrl: string | null;
};

export type FieldIssue = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: FieldIssue[] = [],
  ) {
    super(message);
  }
}

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Cover image for cards, the dashboard and the detail page: the flagged primary image, else the first image. */
export function coverImageUrl(media: ListingMedia[] | undefined): string | null {
  const list = media ?? [];
  return list.find((m) => m.isPrimary && m.mediaType === "IMAGE")?.fileUrl ?? list.find((m) => m.mediaType === "IMAGE")?.fileUrl ?? null;
}

// Listing reads are never cached: a cached copy (kept on disk in .next/cache, even across restarts)
// hid newly added photos and provider edits until a second reload.
export async function getListings(query = ""): Promise<Listing[]> {
  const response = await fetch(`${baseUrl}/api/v1/listings${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error("LISTINGS_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing[] };
  return body.data;
}

export async function getListing(id: string): Promise<Listing | null> {
  const response = await fetch(`${baseUrl}/api/v1/listings/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("LISTING_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing };
  return body.data;
}

/** Sends an authenticated JSON request to the API and unwraps the `{ success, data | error }` envelope. */
async function apiRequest<T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the Rent & Nest API. Check that it is running.");
  }
  const body = (await response.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error?: { code?: string; message?: string; details?: FieldIssue[] } }
    | null;
  if (!response.ok || !body || body.success !== true) {
    const error = body && body.success === false ? body.error : undefined;
    throw new ApiError(response.status, error?.code ?? "REQUEST_FAILED", error?.message ?? `Request failed (${response.status}).`, error?.details ?? []);
  }
  return body.data;
}

export function getAmenities(): Promise<Amenity[]> {
  return apiRequest<Amenity[]>("/api/v1/amenities", null);
}

export function getProviderListings(token: string): Promise<Listing[]> {
  return apiRequest<Listing[]>("/api/v1/provider/listings", token);
}

export function getProviderListing(token: string, id: string): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/provider/listings/${encodeURIComponent(id)}`, token);
}

export function createShortTermListing(token: string, payload: ShortTermListingPayload, status: "DRAFT" | "PENDING_REVIEW"): Promise<Listing> {
  return apiRequest<Listing>("/api/v1/provider/listings/short-term", token, { method: "POST", body: JSON.stringify({ ...payload, status }) });
}

export function updateShortTermListing(
  token: string,
  id: string,
  changes: Partial<ShortTermListingPayload> & { status?: "DRAFT" | "PENDING_REVIEW" | "ARCHIVED" },
): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/provider/listings/${encodeURIComponent(id)}`, token, { method: "PATCH", body: JSON.stringify(changes) });
}
