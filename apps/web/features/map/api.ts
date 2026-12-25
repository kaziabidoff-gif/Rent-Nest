import { API_BASE_URL } from "../../shared/api/client";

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
