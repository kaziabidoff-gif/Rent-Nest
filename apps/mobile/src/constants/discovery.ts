/**
 * Discovery categories. `filter` is null for categories the data model does not support yet;
 * they render as disabled "Coming soon" entries.
 */
export type CategoryFilter = { type?: 'LONG_TERM' | 'SHORT_TERM'; propertyType?: string };

export const CATEGORIES: Array<{ label: string; icon: string; filter: CategoryFilter | null }> = [
  { label: 'Homes', icon: '⌂', filter: { type: 'LONG_TERM' } },
  { label: 'Stays', icon: '▣', filter: { type: 'SHORT_TERM' } },
  { label: 'Venues', icon: '⌑', filter: { propertyType: 'VENUE,HALL' } },
  { label: 'Activities', icon: '✦', filter: null },
  { label: 'Sports', icon: '◉', filter: null },
  { label: 'Games', icon: '◇', filter: null },
];
