function positiveNumber(raw: string | undefined, fallback: number) {
  const value = Number(raw);
  return raw && Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Tunable values for Neighbourhood Insights. Client input never changes these. */
export const INSIGHT_RADII = [500, 1000, 2000] as const;
export const DEFAULT_RADIUS_M = 1000;
export const MAX_PLACES_PER_LISTING = 150;
export const MAP_FACILITY_CAP = 500;
export const INSIGHT_ELEMENT_CAP = 600;

export const config = {
  get cacheFreshMs() {
    return positiveNumber(process.env.INSIGHTS_CACHE_TTL_MS, 7 * 86_400_000);
  },
  staleMs: 30 * 86_400_000,
  get mapMaxSpanDeg() {
    return positiveNumber(process.env.MAP_FACILITY_MAX_SPAN_DEG, 0.1);
  },
  insightsCacheEntries: 2_000,
  boundsCacheEntries: 500,
  rateLimits: {
    insights: { windowMs: 60_000, max: 30 },
    facilities: { windowMs: 60_000, max: 20 },
    categories: { windowMs: 60_000, max: 60 },
  },
};
