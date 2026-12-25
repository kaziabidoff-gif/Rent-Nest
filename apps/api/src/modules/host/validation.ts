import { ValidationError, type FieldIssue } from "../listings/errors";

export const HOSTING_TYPES = ["SPACE", "VENUE", "ACTIVITY", "SKILL", "EXPERIENCE"] as const;
export type HostingType = (typeof HOSTING_TYPES)[number];

export const DOCUMENT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const BD_PHONE = /^(\+?880|0)1[3-9]\d{8}$/;

export type ApplicationInput = {
  hostingTypes: HostingType[];
  bio: string;
  city: string;
  area: string;
  phone: string;
  documentKey: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bounded(
  issues: FieldIssue[],
  body: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
): string {
  const value = body[field];
  if (typeof value !== "string") {
    issues.push({ field, message: "Is required." });
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max)
    issues.push({ field, message: `Must be ${min} to ${max} characters.` });
  return trimmed;
}

/** Validates a host application. Optional `documentKey` values must live under the caller's private prefix. */
export function parseApplication(body: unknown, userId: string): ApplicationInput {
  if (!isRecord(body))
    throw new ValidationError([{ field: "body", message: "Must be a JSON object." }]);
  const issues: FieldIssue[] = [];

  const rawTypes = body.hostingTypes;
  let hostingTypes: HostingType[] = [];
  if (
    !Array.isArray(rawTypes) ||
    rawTypes.length < 1 ||
    rawTypes.length > HOSTING_TYPES.length ||
    !rawTypes.every((type) => (HOSTING_TYPES as readonly unknown[]).includes(type))
  ) {
    issues.push({
      field: "hostingTypes",
      message: `Choose 1 to ${HOSTING_TYPES.length} of: ${HOSTING_TYPES.join(", ")}.`,
    });
  } else hostingTypes = [...new Set(rawTypes as HostingType[])];

  const bio = bounded(issues, body, "bio", 20, 600);
  const city = bounded(issues, body, "city", 2, 100);
  const area = bounded(issues, body, "area", 2, 100);
  const phone = typeof body.phone === "string" ? body.phone.trim().replace(/[\s-]/g, "") : "";
  if (!BD_PHONE.test(phone))
    issues.push({
      field: "phone",
      message: "Must be a Bangladesh mobile number, for example 01712345678.",
    });

  let documentKey: string | null = null;
  if (body.documentKey !== undefined && body.documentKey !== null) {
    if (typeof body.documentKey !== "string") {
      issues.push({ field: "documentKey", message: "Must be a string when provided." });
    } else if (body.documentKey.trim()) {
      const key = body.documentKey.trim();
      if (!key.startsWith(`verification/${userId}/`) || key.includes(".."))
        issues.push({
          field: "documentKey",
          message: "This file does not belong to your account.",
        });
      else documentKey = key;
    }
  }

  if (issues.length) throw new ValidationError(issues);
  return { hostingTypes, bio, city, area, phone, documentKey };
}

export function parseDocumentPresign(body: unknown): {
  contentType: string;
  sizeBytes: number;
  extension: string;
} {
  const issues: FieldIssue[] = [];
  const input = isRecord(body) ? body : {};
  const contentType =
    typeof input.contentType === "string" ? input.contentType.trim().toLowerCase() : "";
  const extension = DOCUMENT_TYPES[contentType];
  if (!extension)
    issues.push({
      field: "contentType",
      message: "Only JPEG, PNG, WebP or PDF files are accepted.",
    });
  const sizeBytes = input.sizeBytes;
  if (typeof sizeBytes !== "number" || !Number.isInteger(sizeBytes) || sizeBytes <= 0)
    issues.push({
      field: "sizeBytes",
      message: "File size must be a positive whole number of bytes.",
    });
  else if (sizeBytes > MAX_DOCUMENT_BYTES)
    issues.push({ field: "sizeBytes", message: "The file must be 5 MB or smaller." });
  if (issues.length) throw new ValidationError(issues);
  return { contentType, sizeBytes: sizeBytes as number, extension: extension as string };
}
