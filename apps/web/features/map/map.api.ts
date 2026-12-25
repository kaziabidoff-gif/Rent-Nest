import { API_BASE_URL } from "@/shared/api/client";
import { type Listing } from "../listings/listings.types";

export type LocationResult = { id: string; label: string; latitude: number; longitude: number };

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationResult[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/locations/search?q=${encodeURIComponent(query)}`,
    { signal },
  );
  if (!response.ok) throw new Error("LOCATION_SEARCH_UNAVAILABLE");
  const body = (await response.json()) as { data: LocationResult[] };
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
