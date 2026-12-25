/** The Explore filters as they appear in the address bar, so a search can be shared and reloaded. */
import { type RawSearchParams, type TravelMode } from "../search/listing-search";

export const TRAVEL_MINUTES = [15, 20, 30, 45] as const;
export const PRICE_LIMITS = [1000, 2500, 5000, 20000] as const;
export const DISTANCE_LIMITS = [1, 2] as const;
export const DEFAULT_MINUTES = 30;

export const MODE_NAMES: Record<
  TravelMode,
  "explore.bus" | "explore.car" | "explore.bicycle" | "explore.walk"
> = {
  TRANSIT: "explore.bus",
  DRIVE: "explore.car",
  BICYCLE: "explore.bicycle",
  WALK: "explore.walk",
};

function positive(value: string | string[] | undefined): number | null {
  const number = Number([value].flat()[0]);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function readMinutes(params: RawSearchParams): number {
  return positive(params.minutes) ?? DEFAULT_MINUTES;
}

export function readDistance(params: RawSearchParams): number | null {
  return positive(params.within);
}

/** The address of Explore with some filters changed. An empty value removes that filter. */
export function exploreHref(
  current: string,
  changes: Record<string, string | number | null | undefined>,
): string {
  const query = new URLSearchParams(current);
  query.delete("page");
  for (const [key, value] of Object.entries(changes)) {
    if (value === null || value === undefined || value === "") query.delete(key);
    else query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `/listings?${text}` : "/listings";
}
