import { apiRequest, jsonBody } from "@/shared/api/client";
import {
  type ShortTermCategory,
  type PricingUnit,
  type DurationUnit,
  type ExtraChargeType,
  type Listing,
} from "../listings/listings.types";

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
