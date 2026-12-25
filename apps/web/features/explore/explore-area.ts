/** "Search this area": what to ask the API for. */
import { normalizeSearch, toQueryString } from "../search/listing-search";

export type Area = { north: number; south: number; east: number; west: number };

export function areaQuery(pageQuery: string, area: Area): string {
  const search = normalizeSearch(Object.fromEntries(new URLSearchParams(pageQuery)));
  // Every kind is fetched, as on the first load, so the kind tiles can still switch.
  delete search.single.type;
  const query = new URLSearchParams(toQueryString(search, 1));
  for (const edge of ["north", "south", "east", "west"] as const)
    query.set(edge, String(area[edge]));
  return `?${query}`;
}
