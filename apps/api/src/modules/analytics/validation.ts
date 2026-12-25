import { ListingType } from "@prisma/client";
import { isUuid } from "../../core/uuid";
import { ValidationError, type FieldIssue } from "../listings/errors";

/**
 * Runtime validation for the analytics query string. Hand-written like the other modules (the API has no Zod
 * dependency); every parser throws ValidationError (400 VALIDATION_ERROR) with field details.
 *
 * All dates are calendar days in Bangladesh time (Asia/Dhaka, UTC+6, no daylight saving), so a range
 * "2026-12-01..2026-12-07" covers 2026-11-30T18:00Z up to (not including) 2026-12-07T18:00Z.
 */

export const ANALYTICS_PERIODS = ["7d", "30d", "90d", "12m", "custom"] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];
export type Granularity = "day" | "week" | "month";

export const ANALYTICS_TIME_ZONE = "Asia/Dhaka";
export const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** Longest custom range, so one report never loads more than about a year of rows. */
export const MAX_RANGE_DAYS = 366;
const DEFAULT_PERIOD: AnalyticsPeriod = "30d";

export type AnalyticsRange = {
  period: AnalyticsPeriod;
  /** First and last calendar day (inclusive), YYYY-MM-DD in Dhaka time. */
  from: string;
  to: string;
  /** UTC instants: start of `from` and start of the day after `to` (exclusive). */
  start: Date;
  endExclusive: Date;
  granularity: Granularity;
};

export type AnalyticsFilters = {
  range: AnalyticsRange;
  providerId?: string;
  listingType?: ListingType;
};
export type ProviderPage = { page: number; limit: number };

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses a real calendar date (rejects 2026-02-30) and returns the UTC instant of its Dhaka midnight. */
export function dhakaMidnight(date: string): Date | null {
  const match = DATE_PATTERN.exec(date);
  if (!match) return null;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const utc = Date.UTC(y, m - 1, d);
  const check = new Date(utc);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d)
    return null;
  return new Date(utc - DHAKA_OFFSET_MS);
}

/** The Dhaka calendar day (YYYY-MM-DD) that contains the given instant. */
export function dhakaDate(instant: Date): string {
  return new Date(instant.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Days ≤ 31 are shown per day, ≤ 92 per 7-day block from the start date, longer ranges per calendar month. */
export function granularityFor(days: number): Granularity {
  if (days <= 31) return "day";
  if (days <= 92) return "week";
  return "month";
}

function text(query: Record<string, unknown>, key: string): string | undefined {
  const value = query[key];
  if (Array.isArray(value))
    return typeof value[0] === "string" && value[0].trim() !== "" ? value[0].trim() : undefined;
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function buildRange(period: AnalyticsPeriod, from: string, to: string): AnalyticsRange {
  const start = dhakaMidnight(from)!;
  const endExclusive = dhakaMidnight(addDays(to, 1))!;
  const days = Math.round((endExclusive.getTime() - start.getTime()) / DAY_MS);
  return {
    period,
    from,
    to,
    start,
    endExclusive,
    granularity: period === "12m" ? "month" : granularityFor(days),
  };
}

/** Resolves a preset period to concrete dates ending today (Dhaka time). */
function presetRange(period: Exclude<AnalyticsPeriod, "custom">, now: Date): AnalyticsRange {
  const today = dhakaDate(now);
  if (period === "12m") {
    // The current month and the 11 before it, starting on the 1st, so every monthly bucket is a whole month.
    const [y, m] = today.split("-").map(Number) as [number, number];
    const from = new Date(Date.UTC(y, m - 1 - 11, 1)).toISOString().slice(0, 10);
    return buildRange(period, from, today);
  }
  const days = period === "7d" ? 7 : period === "30d" ? 30 : 90;
  return buildRange(period, addDays(today, -(days - 1)), today);
}

/**
 * Parses `period`, `from`, `to`, `providerId` and `listingType`.
 * - `period` defaults to 30d. `from`/`to` are only allowed (and both required) with `period=custom`;
 *   giving `from`/`to` without a period implies custom.
 * - `providerId` is a ProviderProfile id (the `Listing.providerId` relation), not a User id.
 */
export function parseAnalyticsQuery(
  query: Record<string, unknown>,
  now: Date = new Date(),
): AnalyticsFilters {
  const issues: FieldIssue[] = [];
  const rawPeriod = text(query, "period");
  const rawFrom = text(query, "from");
  const rawTo = text(query, "to");

  let period: AnalyticsPeriod = DEFAULT_PERIOD;
  if (rawPeriod !== undefined) {
    if ((ANALYTICS_PERIODS as readonly string[]).includes(rawPeriod))
      period = rawPeriod as AnalyticsPeriod;
    else
      issues.push({ field: "period", message: `Must be one of: ${ANALYTICS_PERIODS.join(", ")}.` });
  } else if (rawFrom !== undefined || rawTo !== undefined) {
    period = "custom";
  }

  let range: AnalyticsRange | undefined;
  if (period === "custom") {
    const start = rawFrom === undefined ? null : dhakaMidnight(rawFrom);
    const end = rawTo === undefined ? null : dhakaMidnight(rawTo);
    if (!start)
      issues.push({
        field: "from",
        message:
          rawFrom === undefined
            ? "Is required for a custom range."
            : "Must be a real date in YYYY-MM-DD format.",
      });
    if (!end)
      issues.push({
        field: "to",
        message:
          rawTo === undefined
            ? "Is required for a custom range."
            : "Must be a real date in YYYY-MM-DD format.",
      });
    if (start && end && rawFrom && rawTo) {
      const days = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
      if (days < 1) issues.push({ field: "to", message: "Must be on or after from." });
      else if (days > MAX_RANGE_DAYS)
        issues.push({ field: "to", message: `The range can be at most ${MAX_RANGE_DAYS} days.` });
      else range = buildRange("custom", rawFrom, rawTo);
    }
  } else if (!issues.some((issue) => issue.field === "period")) {
    if (rawFrom !== undefined || rawTo !== undefined)
      issues.push({
        field: rawFrom !== undefined ? "from" : "to",
        message: "from and to can only be used with period=custom.",
      });
    else range = presetRange(period as Exclude<AnalyticsPeriod, "custom">, now);
  }

  const providerId = text(query, "providerId");
  if (providerId !== undefined && !isUuid(providerId))
    issues.push({ field: "providerId", message: "Must be a provider profile ID (UUID)." });

  const rawType = text(query, "listingType");
  let listingType: ListingType | undefined;
  if (rawType !== undefined) {
    if ((Object.values(ListingType) as string[]).includes(rawType))
      listingType = rawType as ListingType;
    else
      issues.push({
        field: "listingType",
        message: `Must be one of: ${Object.values(ListingType).join(", ")}.`,
      });
  }

  if (issues.length || !range)
    throw new ValidationError(
      issues.length ? issues : [{ field: "period", message: "The date range is invalid." }],
    );
  return { range, ...(providerId ? { providerId } : {}), ...(listingType ? { listingType } : {}) };
}

/** `page` (default 1) and `limit` (default 20, max 100) for the provider table. */
export function parseProviderPage(query: Record<string, unknown>): ProviderPage {
  const issues: FieldIssue[] = [];
  const read = (key: string, fallback: number, max: number) => {
    const raw = text(query, key);
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > max) {
      issues.push({ field: key, message: `Must be a whole number from 1 to ${max}.` });
      return fallback;
    }
    return value;
  };
  const page = read("page", 1, 10_000);
  const limit = read("limit", 20, 100);
  if (issues.length) throw new ValidationError(issues);
  return { page, limit };
}
