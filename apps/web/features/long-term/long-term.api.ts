import { apiRequest, jsonBody } from "@/shared/api/client";
import { type Listing } from "../listings/listings.types";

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

export type HomeStatus = "AVAILABLE" | "RENTED" | "TAKEN_DOWN";

/** Owner switches for an approved home. "AVAILABLE" also answers the 30-day question. */
export function setHomeStatus(token: string, id: string, status: HomeStatus): Promise<Listing> {
  return apiRequest<Listing>(`/api/v1/listings/${encodeURIComponent(id)}/status`, token, {
    method: "POST",
    body: jsonBody({ status }),
  });
}
