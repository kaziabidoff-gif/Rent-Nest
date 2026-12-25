import { API_BASE_URL, apiRequest } from "@/shared/api/client";
import { type Amenity, type Listing } from "./listings.types";

// Listing reads are never cached: a cached copy (kept on disk in .next/cache, even across restarts)
// hid newly added photos and provider edits until a second reload.
export async function getListings(query = ""): Promise<Listing[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error("LISTINGS_UNAVAILABLE");
  const body = (await response.json()) as { data: Listing[] };
  return body.data;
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

// The amenity list is reference data that barely ever changes, so a short cache keeps Explore
// and the filter dialog opening instantly instead of refetching it on every page.
export function getAmenities(): Promise<Amenity[]> {
  return apiRequest<Amenity[]>("/api/v1/amenities", null, { next: { revalidate: 300 } });
}
