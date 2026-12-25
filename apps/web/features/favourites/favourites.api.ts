import { apiRequest } from "@/shared/api/client";
import { type Listing } from "../listings/listings.types";

/** One saved listing from GET /api/v1/favourites. */
export type FavouriteItem = { listingId: string; savedAt: string; listing: Listing };

// Favourites (Module 2): any signed-in user

export function getFavourites(token: string): Promise<FavouriteItem[]> {
  return apiRequest<FavouriteItem[]>("/api/v1/favourites", token);
}

export function saveFavourite(
  token: string,
  listingId: string,
): Promise<{ listingId: string; savedAt: string; saved: true }> {
  return apiRequest(`/api/v1/favourites/${encodeURIComponent(listingId)}`, token, {
    method: "POST",
  });
}

export function removeFavourite(
  token: string,
  listingId: string,
): Promise<{ listingId: string; saved: false }> {
  return apiRequest(`/api/v1/favourites/${encodeURIComponent(listingId)}`, token, {
    method: "DELETE",
  });
}
