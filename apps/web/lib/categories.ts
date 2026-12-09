/**
 * Discovery categories. `query` is null for categories the data model does not support yet;
 * they render as disabled "Coming soon" entries.
 */
export const CATEGORIES: Array<{ label: string; icon: string; query: string | null }> = [
  { label: "Homes", icon: "⌂", query: "?type=LONG_TERM" },
  { label: "Stays", icon: "▣", query: "?type=SHORT_TERM" },
  { label: "Venues", icon: "◇", query: "?propertyType=VENUE,HALL" },
  { label: "Activities", icon: "✦", query: null },
  { label: "Sports", icon: "○", query: null },
  { label: "Games", icon: "♢", query: null },
];
