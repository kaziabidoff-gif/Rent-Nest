import type { IconName } from "../../../shared/ui/icons/icon-paths";

/** What a visitor can look for on the home map. Long-term homes are their own choice, so they never crowd out things to do. */
export const HOME_KINDS = [
  { id: "all", icon: "compass", query: "type=EXPERIENCE,SHORT_TERM" },
  { id: "experiences", icon: "spark", query: "type=EXPERIENCE" },
  { id: "stays", icon: "stay", query: "type=SHORT_TERM&propertyType=STAY" },
  { id: "venues", icon: "venue", query: "type=SHORT_TERM&propertyType=VENUE,HALL" },
  { id: "homes", icon: "home", query: "type=LONG_TERM" },
] as const satisfies ReadonlyArray<{ id: string; icon: IconName; query: string }>;
export type HomeKind = (typeof HOME_KINDS)[number]["id"];

export type MapBox = { north: number; south: number; east: number; west: number };

/**
 * Launch neighbourhoods. A working choice for the prototype: the final two or three are still to be decided.
 * The home map opens on the box that holds all of them.
 */
export const LAUNCH_AREAS = [
  { id: "oldDhaka", box: { north: 23.732, south: 23.7, east: 90.425, west: 90.383 } },
  { id: "dhanmondi", box: { north: 23.762, south: 23.732, east: 90.388, west: 90.362 } },
  { id: "gulshan", box: { north: 23.81, south: 23.772, east: 90.427, west: 90.395 } },
] as const satisfies ReadonlyArray<{ id: string; box: MapBox }>;
export type LaunchArea = (typeof LAUNCH_AREAS)[number]["id"];

export const LAUNCH_BOX: MapBox = {
  north: Math.max(...LAUNCH_AREAS.map(({ box }) => box.north)),
  south: Math.min(...LAUNCH_AREAS.map(({ box }) => box.south)),
  east: Math.max(...LAUNCH_AREAS.map(({ box }) => box.east)),
  west: Math.min(...LAUNCH_AREAS.map(({ box }) => box.west)),
};

/** The API returns at most this many places at once; a full page means there may be more in view. */
export const HOME_MAP_LIMIT = 50;

export function homeMapQuery(kind: HomeKind, box: MapBox): string {
  const query = new URLSearchParams(HOME_KINDS.find((item) => item.id === kind)?.query);
  for (const side of ["north", "south", "east", "west"] as const) query.set(side, box[side].toFixed(5));
  query.set("limit", String(HOME_MAP_LIMIT));
  return `?${query}`;
}

/** The same choice as a /listings link, for people who prefer a list. */
export function homeListHref(kind: HomeKind): string {
  return `/listings?${HOME_KINDS.find((item) => item.id === kind)?.query}`;
}
