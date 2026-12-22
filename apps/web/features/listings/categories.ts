import type { IconName } from "../../shared/ui/icons/icon-paths";

/**
 * Discovery categories. `query` is null for categories the data model does not support yet;
 * they render as disabled "Coming soon" entries.
 * Module 2 (2026-12-12): Stays, Activities, Sports and Games now map to the short-term categories
 * added in Module 1, so every tile opens a real filtered search on /listings.
 */
export const CATEGORIES: Array<{ label: string; icon: IconName; query: string | null }> = [
  { label: "Homes", icon: "home", query: "?type=LONG_TERM" },
  { label: "Stays", icon: "stay", query: "?category=SHORT_STAY_FLAT,RESORT" },
  { label: "Experiences", icon: "compass", query: "?type=EXPERIENCE" },
  { label: "Venues", icon: "venue", query: "?propertyType=VENUE,HALL" },
  { label: "Activities", icon: "spark", query: "?category=MOVIE_THEATER,PRIVATE_DINING" },
  { label: "Sports", icon: "sports", query: "?category=SPORTS_TURF" },
  { label: "Games", icon: "games", query: "?category=GAMING_ZONE" },
];
