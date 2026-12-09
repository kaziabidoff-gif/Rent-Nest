export type MediaKind = "IMAGE" | "VIDEO";

export type ListingMediaItem = {
  id: string;
  listingId: string;
  fileUrl: string | null;
  mediaType: MediaKind;
  isPrimary: boolean;
  displayOrder: number;
  createdAt: string;
};

export type MediaPresignResult = { uploadUrl: string; storageKey: string; fileUrl: string; mediaType: MediaKind; expiresInSeconds: number };

export type Listing = {
  id: string;
  title: string;
  description: string;
  listingType: "LONG_TERM" | "SHORT_TERM";
  propertyType: string;
  status?: string;
  address: string;
  city: string;
  area: string | null;
  price: string;
  currency: string;
  /** Exact coordinates: only present in the authenticated owner response. */
  latitude?: string | null;
  longitude?: string | null;
  publicLatitude: string | null;
  publicLongitude: string | null;
  media: ListingMediaItem[];
  longTermDetails: {
    bedrooms: number | null;
    bathrooms: number | null;
    floorAreaSqft: string | null;
    floorNumber?: number | null;
    furnished?: boolean | null;
    availableFrom?: string | null;
    minimumLeaseMonths?: number | null;
    securityDeposit?: string | null;
  } | null;
  shortTermDetails: { durationUnit: "HOUR" | "DAY" | "NIGHT" } | null;
  amenities: Array<{ name: string }>;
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

export type LocationResult = { id: string; label: string; latitude: number; longitude: number };

export type ApiFieldError = { field: string; message: string };

export class ApiError extends Error {
  constructor(message: string, public readonly details: ApiFieldError[] = [], public readonly code = "") {
    super(message);
  }
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Cover image for cards, popups and galleries: the flagged primary image, else the first image. */
export function coverImageUrl(media: ListingMediaItem[] | undefined): string | null {
  const list = media ?? [];
  return list.find((m) => m.isPrimary && m.mediaType === "IMAGE")?.fileUrl ?? list.find((m) => m.mediaType === "IMAGE")?.fileUrl ?? null;
}

/** Price suffix for a listing: long-term rent is monthly; short-term uses the listing's duration unit. */
export function priceUnit(listing: Pick<Listing, "listingType" | "shortTermDetails">): string {
  if (listing.listingType === "LONG_TERM") return "/ month";
  const unit = listing.shortTermDetails?.durationUnit;
  return unit === "HOUR" ? "/ hour" : unit === "DAY" ? "/ day" : "/ night";
}

export function formatLocation(listing: Pick<Listing, "area" | "city">): string {
  return listing.area ? `${listing.area}, ${listing.city}` : listing.city;
}

// ---- Public reads ----

export async function getListings(query = ""): Promise<Listing[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${query}`, { next: { revalidate: 30 } });
  if (!response.ok) throw new Error("LISTINGS_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing[] };
  return body.data;
}

export async function getListing(id: string): Promise<Listing | null> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${encodeURIComponent(id)}`, { next: { revalidate: 30 } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("LISTING_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing };
  return body.data;
}

export async function getMapListings(query = ""): Promise<Listing[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error("LISTINGS_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing[] };
  return body.data;
}

export async function searchLocations(query: string, signal?: AbortSignal): Promise<LocationResult[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/locations/search?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error("LOCATION_SEARCH_UNAVAILABLE");
  const body = (await response.json()) as { data: LocationResult[] };
  return body.data;
}

// ---- Authenticated provider requests ----

async function providerRequest<T>(path: string, token: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(data !== undefined ? { "Content-Type": "application/json" } : {}) },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  }).catch(() => {
    throw new ApiError("The API could not be reached. Check that it is running.", [], "NETWORK_ERROR");
  });
  const body = (await response.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string; details?: ApiFieldError[] } } | null;
  if (!response.ok) throw new ApiError(body?.error?.message ?? `Request failed (${response.status}).`, body?.error?.details ?? [], body?.error?.code ?? "");
  return body?.data as T;
}

export function getMyListings(token: string): Promise<Listing[]> {
  return providerRequest<Listing[]>("/me", token);
}

export function createLongTermListing(token: string, data: LongTermListingPayload): Promise<Listing> {
  return providerRequest<Listing>("", token, "POST", data);
}

export function updateLongTermListing(token: string, id: string, data: LongTermListingPayload): Promise<Listing> {
  return providerRequest<Listing>(`/${encodeURIComponent(id)}`, token, "PATCH", data);
}

const mediaPath = (id: string) => `/${encodeURIComponent(id)}/media`;

export function presignListingMedia(token: string, listingId: string, file: { fileName: string; contentType: string; sizeBytes: number }): Promise<MediaPresignResult> {
  return providerRequest<MediaPresignResult>(`${mediaPath(listingId)}/presign`, token, "POST", file);
}

export function confirmListingMedia(token: string, listingId: string, data: { storageKey: string; fileUrl: string; mediaType: MediaKind; isPrimary?: boolean }): Promise<ListingMediaItem> {
  return providerRequest<ListingMediaItem>(mediaPath(listingId), token, "POST", data);
}

export async function reorderListingMedia(token: string, listingId: string, items: Array<{ id: string; displayOrder: number; isPrimary?: boolean }>): Promise<ListingMediaItem[]> {
  return (await providerRequest<{ media: ListingMediaItem[] }>(`${mediaPath(listingId)}/reorder`, token, "PATCH", { items })).media;
}

export async function deleteListingMedia(token: string, listingId: string, mediaId: string): Promise<ListingMediaItem[]> {
  return (await providerRequest<{ media: ListingMediaItem[] }>(`${mediaPath(listingId)}/${encodeURIComponent(mediaId)}`, token, "DELETE")).media;
}

/** Direct browser-to-R2 PUT using the presigned URL; XHR is used because fetch cannot report upload progress. */
export function uploadFileToStorage(uploadUrl: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(`Cloud storage rejected the upload (${xhr.status}).`, [], "STORAGE_UPLOAD_FAILED"));
    xhr.onerror = () =>
      reject(new ApiError("The file could not reach cloud storage. Check the R2 bucket CORS policy and your connection.", [], "STORAGE_UPLOAD_FAILED"));
    xhr.send(file);
  });
}
