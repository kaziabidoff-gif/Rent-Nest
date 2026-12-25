import {
  DurationUnit,
  ExtraChargeType,
  ListingStatus,
  PricingUnit,
  ShortTermCategory,
} from "@prisma/client";
import { ValidationError, type FieldIssue } from "../../core/errors";
import { isUuid } from "../../core/uuid";
import { COVER_PHOTO_FIELD, parseCoverPhotoUrl } from "../media/media.cover-photo";

export type ExtraChargeInput = {
  name: string;
  /** Decimal string with at most two fractional digits, e.g. "500" or "149.50". */
  amount: string;
  chargeType: ExtraChargeType;
  isMandatory: boolean;
};

/** A complete, validated short-term listing. Money values stay decimal strings until Prisma stores them. */
export type ShortTermListingInput = {
  title: string;
  description: string;
  address: string;
  city: string;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
  price: string;
  category: ShortTermCategory;
  pricingUnit: PricingUnit;
  sessionDurationMinutes: number | null;
  capacity: number;
  durationUnit: DurationUnit;
  minimumDuration: number;
  maximumDuration: number;
  checkInTime: string | null;
  checkOutTime: string | null;
  rules: string[];
  cancellationPolicy: string | null;
  extraCharges: ExtraChargeInput[];
  amenityIds: string[];
};

export type ProviderEditableStatus = "DRAFT" | "PENDING_REVIEW" | "ARCHIVED";

/** Short-term bookings may last at most 2 days: 48 hours, or 2 days/nights. */
export const MAX_DURATION_BY_UNIT: Record<DurationUnit, number> = { HOUR: 48, DAY: 2, NIGHT: 2 };
/** How the price is charged must match how the booking is measured, or the total makes no sense. */
export const DURATION_UNITS_BY_PRICING_UNIT: Record<PricingUnit, readonly DurationUnit[]> = {
  HOUR: ["HOUR"],
  SESSION: ["HOUR"],
  DAY: ["DAY", "NIGHT"],
};
const MINUTES_PER_DURATION_UNIT: Record<DurationUnit, number> = {
  HOUR: 60,
  DAY: 1440,
  NIGHT: 1440,
};
const MAX_SESSION_MINUTES = 48 * 60;
const MAX_RULES = 20;
const MAX_EXTRA_CHARGES = 20;
const MAX_AMENITIES = 50;

export const SHORT_TERM_LISTING_FIELDS = [
  "title",
  "description",
  "address",
  "city",
  "area",
  "latitude",
  "longitude",
  "price",
  "category",
  "pricingUnit",
  "sessionDurationMinutes",
  "capacity",
  "durationUnit",
  "minimumDuration",
  "maximumDuration",
  "checkInTime",
  "checkOutTime",
  "rules",
  "cancellationPolicy",
  "extraCharges",
  "amenityIds",
] as const;

const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export { isUuid };

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isBlank(value: unknown) {
  return (
    value === undefined || value === null || (typeof value === "string" && value.trim() === "")
  );
}

type StringOptions = { min: number; max: number; required: boolean };

export function readString(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  options: StringOptions,
): string | null {
  if (isBlank(value)) {
    if (options.required) issues.push({ field, message: "This field is required." });
    return null;
  }
  if (typeof value !== "string") {
    issues.push({ field, message: "Must be text." });
    return null;
  }
  const text = value.trim();
  if (text.length < options.min || text.length > options.max) {
    issues.push({
      field,
      message: `Must be between ${options.min} and ${options.max} characters.`,
    });
    return null;
  }
  return text;
}

type IntegerOptions = { min: number; max: number; required: boolean };

export function readInteger(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  options: IntegerOptions,
): number | null {
  if (isBlank(value)) {
    if (options.required) issues.push({ field, message: "This field is required." });
    return null;
  }
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof number !== "number" || !Number.isInteger(number)) {
    issues.push({ field, message: "Must be a whole number." });
    return null;
  }
  if (number < options.min || number > options.max) {
    issues.push({ field, message: `Must be between ${options.min} and ${options.max}.` });
    return null;
  }
  return number;
}

export function readCoordinate(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  limit: number,
): number | null {
  if (isBlank(value)) return null;
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof number !== "number" || !Number.isFinite(number) || Math.abs(number) > limit) {
    issues.push({ field, message: `Must be a number between -${limit} and ${limit}.` });
    return null;
  }
  return number;
}

export function readMoney(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  mustBePositive: boolean,
): string | null {
  if (isBlank(value)) {
    issues.push({ field, message: "This field is required." });
    return null;
  }
  const text =
    typeof value === "number" && Number.isFinite(value)
      ? String(value)
      : typeof value === "string"
        ? value.trim()
        : "";
  if (!MONEY_PATTERN.test(text)) {
    issues.push({
      field,
      message: "Must be an amount with at most 2 decimal places (max 9,999,999,999.99).",
    });
    return null;
  }
  if (mustBePositive && Number(text) <= 0) {
    issues.push({ field, message: "Must be greater than 0." });
    return null;
  }
  return text;
}

export function readEnum<T extends string>(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  allowed: readonly T[],
): T | null {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value))
    return value as T;
  issues.push({ field, message: `Must be one of: ${allowed.join(", ")}.` });
  return null;
}

function readTime(issues: FieldIssue[], value: unknown, field: string): string | null {
  if (isBlank(value)) return null;
  if (typeof value !== "string" || !TIME_PATTERN.test(value.trim())) {
    issues.push({ field, message: "Must be a 24-hour time in HH:MM format." });
    return null;
  }
  return value.trim();
}

function readRules(issues: FieldIssue[], value: unknown): string[] {
  if (isBlank(value)) return [];
  if (!Array.isArray(value) || value.some((rule) => typeof rule !== "string")) {
    issues.push({ field: "rules", message: "Must be a list of text rules." });
    return [];
  }
  const rules = value.map((rule: string) => rule.trim()).filter(Boolean);
  if (rules.length > MAX_RULES)
    issues.push({ field: "rules", message: `At most ${MAX_RULES} rules are allowed.` });
  rules.forEach((rule, index) => {
    if (rule.length > 300)
      issues.push({
        field: `rules[${index}]`,
        message: "Each rule must be at most 300 characters.",
      });
  });
  return rules;
}

function readExtraCharges(issues: FieldIssue[], value: unknown): ExtraChargeInput[] {
  if (isBlank(value)) return [];
  if (!Array.isArray(value)) {
    issues.push({ field: "extraCharges", message: "Must be a list of extra charges." });
    return [];
  }
  if (value.length > MAX_EXTRA_CHARGES) {
    issues.push({
      field: "extraCharges",
      message: `At most ${MAX_EXTRA_CHARGES} extra charges are allowed.`,
    });
    return [];
  }
  const charges: ExtraChargeInput[] = [];
  const seenNames = new Set<string>();
  value.forEach((item: unknown, index) => {
    const prefix = `extraCharges[${index}]`;
    if (!isPlainObject(item)) {
      issues.push({ field: prefix, message: "Must be an object." });
      return;
    }
    const name = readString(issues, item.name, `${prefix}.name`, {
      min: 1,
      max: 100,
      required: true,
    });
    const amount = readMoney(issues, item.amount, `${prefix}.amount`, false);
    const chargeType = readEnum(
      issues,
      item.chargeType,
      `${prefix}.chargeType`,
      Object.values(ExtraChargeType),
    );
    if (item.isMandatory !== undefined && typeof item.isMandatory !== "boolean") {
      issues.push({ field: `${prefix}.isMandatory`, message: "Must be true or false." });
    }
    if (name) {
      const key = name.toLowerCase();
      if (seenNames.has(key))
        issues.push({ field: `${prefix}.name`, message: "Extra charge names must be unique." });
      seenNames.add(key);
    }
    if (name && amount && chargeType) {
      charges.push({ name, amount, chargeType, isMandatory: item.isMandatory === true });
    }
  });
  return charges;
}

function readAmenityIds(issues: FieldIssue[], value: unknown): string[] {
  if (isBlank(value)) return [];
  if (!Array.isArray(value) || !value.every(isUuid)) {
    issues.push({ field: "amenityIds", message: "Must be a list of facility IDs." });
    return [];
  }
  const ids = [...new Set(value.map((id) => id.toLowerCase()))];
  if (ids.length > MAX_AMENITIES)
    issues.push({
      field: "amenityIds",
      message: `At most ${MAX_AMENITIES} facilities are allowed.`,
    });
  return ids;
}

export function rejectUnknownFields(
  issues: FieldIssue[],
  body: Record<string, unknown>,
  allowed: readonly string[],
) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) issues.push({ field: key, message: "Unknown field." });
  }
}

/** Validates a complete short-term listing. Throws ValidationError with every problem found. */
export function parseShortTermListing(raw: Record<string, unknown>): ShortTermListingInput {
  const issues: FieldIssue[] = [];

  const title = readString(issues, raw.title, "title", { min: 5, max: 191, required: true });
  const description = readString(issues, raw.description, "description", {
    min: 20,
    max: 5000,
    required: true,
  });
  const address = readString(issues, raw.address, "address", { min: 5, max: 500, required: true });
  const city = readString(issues, raw.city, "city", { min: 2, max: 100, required: true });
  const area = readString(issues, raw.area, "area", { min: 1, max: 100, required: false });
  const latitude = readCoordinate(issues, raw.latitude, "latitude", 90);
  const longitude = readCoordinate(issues, raw.longitude, "longitude", 180);
  if (
    (latitude === null) !== (longitude === null) &&
    !issues.some((issue) => issue.field === "latitude" || issue.field === "longitude")
  ) {
    issues.push({
      field: "longitude",
      message: "Latitude and longitude must be provided together.",
    });
  }
  const price = readMoney(issues, raw.price, "price", true);
  const category = readEnum(issues, raw.category, "category", Object.values(ShortTermCategory));
  const pricingUnit = readEnum(issues, raw.pricingUnit, "pricingUnit", Object.values(PricingUnit));
  const capacity = readInteger(issues, raw.capacity, "capacity", {
    min: 1,
    max: 100000,
    required: true,
  });
  const durationUnit = readEnum(
    issues,
    raw.durationUnit,
    "durationUnit",
    Object.values(DurationUnit),
  );

  if (
    pricingUnit &&
    durationUnit &&
    !DURATION_UNITS_BY_PRICING_UNIT[pricingUnit].includes(durationUnit)
  ) {
    issues.push({
      field: "durationUnit",
      message:
        pricingUnit === PricingUnit.DAY
          ? "A per-day price needs a duration in days or nights."
          : "Hourly and per-session prices need a duration in hours.",
    });
  }

  // Session length only applies to session pricing; it is cleared for other pricing units.
  const sessionDurationMinutes =
    pricingUnit === PricingUnit.SESSION
      ? readInteger(issues, raw.sessionDurationMinutes, "sessionDurationMinutes", {
          min: 15,
          max: MAX_SESSION_MINUTES,
          required: true,
        })
      : null;

  let minimumDuration: number | null = null;
  let maximumDuration: number | null = null;
  if (durationUnit) {
    const maxAllowed = MAX_DURATION_BY_UNIT[durationUnit];
    const unitLabel = durationUnit.toLowerCase();
    minimumDuration = isBlank(raw.minimumDuration)
      ? 1
      : readInteger(issues, raw.minimumDuration, "minimumDuration", {
          min: 1,
          max: 100000,
          required: true,
        });
    maximumDuration = readInteger(issues, raw.maximumDuration, "maximumDuration", {
      min: 1,
      max: 100000,
      required: true,
    });
    if (maximumDuration !== null && maximumDuration > maxAllowed) {
      issues.push({
        field: "maximumDuration",
        message: `Maximum duration cannot exceed 2 days (${maxAllowed} ${unitLabel}s).`,
      });
      maximumDuration = null;
    }
    if (minimumDuration !== null && maximumDuration !== null && minimumDuration > maximumDuration) {
      issues.push({
        field: "minimumDuration",
        message: "Minimum duration cannot be greater than maximum duration.",
      });
    }
    if (
      sessionDurationMinutes !== null &&
      maximumDuration !== null &&
      sessionDurationMinutes > maximumDuration * MINUTES_PER_DURATION_UNIT[durationUnit]
    ) {
      issues.push({
        field: "sessionDurationMinutes",
        message: "A session cannot be longer than the maximum booking duration.",
      });
    }
  }

  const checkInTime = readTime(issues, raw.checkInTime, "checkInTime");
  const checkOutTime = readTime(issues, raw.checkOutTime, "checkOutTime");
  const rules = readRules(issues, raw.rules);
  const cancellationPolicy = readString(issues, raw.cancellationPolicy, "cancellationPolicy", {
    min: 1,
    max: 2000,
    required: false,
  });
  const extraCharges = readExtraCharges(issues, raw.extraCharges);
  const amenityIds = readAmenityIds(issues, raw.amenityIds);

  if (
    issues.length > 0 ||
    !title ||
    !description ||
    !address ||
    !city ||
    !price ||
    !category ||
    !pricingUnit ||
    capacity === null ||
    !durationUnit ||
    minimumDuration === null ||
    maximumDuration === null
  ) {
    throw new ValidationError(issues);
  }

  return {
    title,
    description,
    address,
    city,
    area,
    latitude,
    longitude,
    price,
    category,
    pricingUnit,
    sessionDurationMinutes,
    capacity,
    durationUnit,
    minimumDuration,
    maximumDuration,
    checkInTime,
    checkOutTime,
    rules,
    cancellationPolicy,
    extraCharges,
    amenityIds,
  };
}

export type CreateShortTermRequest = {
  listing: ShortTermListingInput;
  status: "DRAFT" | "PENDING_REVIEW";
  /** Optional cover photo URL (stored as the primary ListingMedia row); null or absent = no cover. */
  coverPhotoUrl: string | null;
};

export function parseCreateShortTermRequest(body: unknown): CreateShortTermRequest {
  if (!isPlainObject(body))
    throw new ValidationError([{ field: "body", message: "Request body must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  rejectUnknownFields(issues, body, [...SHORT_TERM_LISTING_FIELDS, COVER_PHOTO_FIELD, "status"]);
  const status =
    body.status === undefined
      ? ListingStatus.DRAFT
      : readEnum(issues, body.status, "status", [
          ListingStatus.DRAFT,
          ListingStatus.PENDING_REVIEW,
        ] as const);
  const cover = parseCoverPhotoUrl(body[COVER_PHOTO_FIELD]);
  if (cover.issue) issues.push({ field: COVER_PHOTO_FIELD, message: cover.issue });
  if (issues.length > 0 || !status) throw new ValidationError(issues);
  return { listing: parseShortTermListing(body), status, coverPhotoUrl: cover.value ?? null };
}

export type UpdateShortTermRequest = {
  /** Listing fields present in the request body (not yet validated as a whole). */
  changes: Record<string, unknown>;
  status: ProviderEditableStatus | null;
  /** undefined = leave the cover photo alone; null = remove the URL cover; string = set it. */
  coverPhotoUrl: string | null | undefined;
};

export function parseUpdateShortTermRequest(body: unknown): UpdateShortTermRequest {
  if (!isPlainObject(body))
    throw new ValidationError([{ field: "body", message: "Request body must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  rejectUnknownFields(issues, body, [...SHORT_TERM_LISTING_FIELDS, COVER_PHOTO_FIELD, "status"]);
  const status =
    body.status === undefined
      ? null
      : readEnum(issues, body.status, "status", [
          ListingStatus.DRAFT,
          ListingStatus.PENDING_REVIEW,
          ListingStatus.ARCHIVED,
        ] as const);
  const { status: _status, [COVER_PHOTO_FIELD]: rawCover, ...changes } = body;
  const cover = parseCoverPhotoUrl(rawCover);
  if (cover.issue) issues.push({ field: COVER_PHOTO_FIELD, message: cover.issue });
  const coverChanged = rawCover !== undefined;
  if (Object.keys(changes).length === 0 && body.status === undefined && !coverChanged) {
    issues.push({ field: "body", message: "Provide at least one field to update." });
  }
  if (status === ListingStatus.ARCHIVED && (Object.keys(changes).length > 0 || coverChanged)) {
    issues.push({
      field: "status",
      message: "Archive a listing without changing other fields in the same request.",
    });
  }
  if (issues.length > 0) throw new ValidationError(issues);
  return { changes, status, coverPhotoUrl: cover.value };
}
