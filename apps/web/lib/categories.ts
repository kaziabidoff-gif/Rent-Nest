/**
 * Discovery categories. `query` is null for categories the data model does not support yet;
 * they render as disabled "Coming soon" entries.
 * Module 2 (2026-12-12): Stays, Activities, Sports and Games now map to the short-term categories
 * added in Module 1, so every tile opens a real filtered search on /listings.
 */
export const CATEGORIES: Array<{ label: string; icon: string; query: string | null }> = [
  { label: "Homes", icon: "⌂", query: "?type=LONG_TERM" },
  { label: "Stays", icon: "▣", query: "?category=SHORT_STAY_FLAT,RESORT" },
  { label: "Venues", icon: "◇", query: "?propertyType=VENUE,HALL" },
  { label: "Activities", icon: "✦", query: "?category=MOVIE_THEATER,PRIVATE_DINING" },
  { label: "Sports", icon: "○", query: "?category=SPORTS_TURF" },
  { label: "Games", icon: "♢", query: "?category=GAMING_ZONE" },
];
