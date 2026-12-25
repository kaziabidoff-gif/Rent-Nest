import { type ListingType } from "../listings/listings.types";

/** Pure helpers for the analytics report: query strings, formatting and chart scaling. No React, no fetch. */

export type AnalyticsPeriod = "7d" | "30d" | "90d" | "12m" | "custom";
export type AnalyticsFilters = {
  period: AnalyticsPeriod;
  from?: string;
  to?: string;
  listingType?: ListingType;
  providerId?: string;
};

export const PERIOD_OPTIONS: Array<[AnalyticsPeriod, string]> = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["90d", "90 days"],
  ["12m", "12 months"],
  ["custom", "Custom"],
];
export const MAX_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Builds the query string the analytics API expects. from/to are only sent for a custom range. */
export function analyticsQuery(
  filters: AnalyticsFilters,
  extra: Record<string, number> = {},
): string {
  const params = new URLSearchParams({ period: filters.period });
  if (filters.period === "custom") {
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
  }
  if (filters.listingType) params.set("listingType", filters.listingType);
  if (filters.providerId) params.set("providerId", filters.providerId);
  for (const [key, value] of Object.entries(extra)) params.set(key, String(value));
  return `?${params.toString()}`;
}

/** Client-side check for the custom range, matching the API rules, so an obviously bad range is never sent. */
export function customRangeError(from: string, to: string): string | null {
  if (!from || !to) return "Choose both a start and an end date.";
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return "Enter valid dates.";
  if (end < start) return "The end date must be on or after the start date.";
  if ((end - start) / DAY_MS + 1 > MAX_RANGE_DAYS)
    return `A custom range can be at most ${MAX_RANGE_DAYS} days.`;
  return null;
}

/** "3500.30" → "৳3,500.30". */
export function formatBdt(amount: string | number): string {
  const value = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(value)) return "৳0.00";
  return `৳${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Short money for chart axes: ৳950, ৳3.5k, ৳1.2M. */
export function formatBdtShort(value: number): string {
  if (value >= 1_000_000) return `৳${trim(value / 1_000_000)}M`;
  if (value >= 1_000) return `৳${trim(value / 1_000)}k`;
  return `৳${trim(value)}`;
}

function trim(value: number) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/** 0.6667 → "66.7%"; null (no bookings) → "—". */
export function formatPercent(rate: number | null): string {
  return rate === null
    ? "—"
    : `${(rate * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
}

export function formatRating(rating: number | null): string {
  return rating === null ? "—" : `${rating.toFixed(2)} / 5`;
}

const UTC = { timeZone: "UTC" } as const;
const day = (date: string) => new Date(`${date}T00:00:00Z`);

/** Short label for one trend bucket: "14 Dec", "1–7 Nov" / "29 Nov–5 Dec", or "Jan 2026". */
export function bucketLabel(
  start: string,
  end: string,
  granularity: "day" | "week" | "month",
): string {
  const s = day(start);
  const e = day(end);
  if (granularity === "month")
    return s.toLocaleDateString("en-GB", { ...UTC, month: "short", year: "numeric" });
  const dayMonth = (date: Date) =>
    date.toLocaleDateString("en-GB", { ...UTC, day: "numeric", month: "short" });
  if (granularity === "day" || start === end) return dayMonth(s);
  return s.getUTCMonth() === e.getUTCMonth()
    ? `${s.getUTCDate()}–${dayMonth(e)}`
    : `${dayMonth(s)}–${dayMonth(e)}`;
}

/** Full date range for headings: "14 Dec 2026 – 20 Dec 2026". */
export function rangeLabel(from: string, to: string): string {
  const format = (date: string) =>
    day(date).toLocaleDateString("en-GB", {
      ...UTC,
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return `${format(from)} – ${format(to)}`;
}

/**
 * A round axis maximum at or above the largest value (1, 2, 5 × 10ⁿ steps), so gridlines land on readable
 * numbers. Returns 1 for an all-zero series so bars have a scale to sit on.
 */
export function niceMax(values: readonly number[]): number {
  const max = Math.max(0, ...values);
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * magnitude >= max) return step * magnitude;
  return 10 * magnitude;
}

/** Which bucket labels to print on the x axis so they do not overlap: first, last and evenly spaced ones. */
export function labelIndexes(count: number, maxLabels = 7): number[] {
  if (count <= maxLabels) return Array.from({ length: count }, (_, index) => index);
  const step = (count - 1) / (maxLabels - 1);
  return [...new Set(Array.from({ length: maxLabels }, (_, index) => Math.round(index * step)))];
}

/** Axis maximum for whole-number series: a nice number whose half is also whole, so all three gridlines are integers. */
export function countAxisMax(values: readonly number[]): number {
  const max = niceMax(values);
  return max % 2 === 0 ? max : Math.max(2, Math.ceil(max / 2) * 2);
}
