// Long-term listing input validation.
// Plain TypeScript, no extra library. Only whitelisted fields are read, so
// client-sent status / providerId / currency / listingType / publishedAt are ignored.

// Mirrors the PropertyType enum in apps/api/prisma/schema.prisma exactly.
// OPEN DECISION: which of these are allowed for LONG-TERM listings is not decided yet,
// so nothing is excluded here. To restrict later, remove values from this list only.
export const ALLOWED_PROPERTY_TYPES = ["HOUSE", "APARTMENT", "ROOM", "OFFICE", "HALL", "VENUE", "STAY", "OTHER"] as const;

export type AllowedPropertyType = (typeof ALLOWED_PROPERTY_TYPES)[number];

export type FieldError = { field: string; message: string };

// Clean, trusted shape. Money and coordinates are strings (Prisma Decimal accepts strings).
export type ValidatedLongTermListing = {
       title: string;
       description: string;
       propertyType: AllowedPropertyType;
       address: string;
       city: string;
       area: string;
       latitude: string;
       longitude: string;
       price: string;
       bedrooms: number;
       bathrooms: number;
       floorAreaSqft: string;
       furnished: boolean;
       availableFrom: string; // YYYY-MM-DD
       floorNumber: number | null;
       minimumLeaseMonths: number | null;
       securityDeposit: string | null;
};

export type ValidationResult =
       | { ok: true; data: ValidatedLongTermListing }
       | { ok: false; errors: FieldError[] };

type Source = Record<string, unknown>;

// Prisma "Int" columns are 32-bit. These are technical limits, not business rules.
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

function isMissing(value: unknown) {
       return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}

// maxLength comes from the schema (VarChar). Pass undefined for Text columns (no schema limit).
function readString(src: Source, field: string, maxLength: number | undefined, errors: FieldError[]): string {
       const value = src[field];
       if (isMissing(value)) {
              errors.push({ field, message: `${field} is required.` });
              return "";
       }
       if (typeof value !== "string") {
              errors.push({ field, message: `${field} must be text.` });
              return "";
       }
       const trimmed = value.trim();
       if (maxLength !== undefined && trimmed.length > maxLength) {
              errors.push({ field, message: `${field} must be at most ${maxLength} characters.` });
       }
       return trimmed;
}

// Whole number between min and max. Accepts a number or a numeric string like "3".
function readInteger(src: Source, field: string, min: number, max: number, required: boolean, errors: FieldError[]): number | null {
       const value = src[field];
       if (isMissing(value)) {
              if (required) errors.push({ field, message: `${field} is required.` });
              return null;
       }
       const num = typeof value === "number" ? value : typeof value === "string" && /^-?\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
       if (!Number.isInteger(num) || num < min || num > max) {
              errors.push({ field, message: `${field} must be a whole number between ${min} and ${max}.` });
              return null;
       }
       return num;
}

// Money-like value as a safe decimal string with at most 2 decimals.
// maxIntegerDigits follows the Prisma column: Decimal(12,2) -> 10 digits, Decimal(10,2) -> 8 digits.
function readMoney(src: Source, field: string, options: { required: boolean; allowZero: boolean; maxIntegerDigits: number }, errors: FieldError[]): string | null {
       const value = src[field];
       if (isMissing(value)) {
              if (options.required) errors.push({ field, message: `${field} is required.` });
              return null;
       }
       const text = typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "string" ? value.trim() : "";
       const match = /^(\d+)(\.\d{1,2})?$/.exec(text);
       if (!match || match[1].length > options.maxIntegerDigits) {
              errors.push({ field, message: `${field} must be a valid amount with at most 2 decimal places.` });
              return null;
       }
       if (Number(text) === 0 && !options.allowZero) {
              errors.push({ field, message: `${field} must be greater than 0.` });
              return null;
       }
       return text;
}

// Latitude/longitude. Stored as Decimal(10,7), so we normalise to 7 decimals.
function readCoordinate(src: Source, field: string, limit: number, errors: FieldError[]): string {
       const value = src[field];
       if (isMissing(value)) {
              errors.push({ field, message: `${field} is required.` });
              return "";
       }
       const num = typeof value === "number" ? value : typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value.trim()) : NaN;
       if (!Number.isFinite(num) || Math.abs(num) > limit) {
              errors.push({ field, message: `${field} must be a number between -${limit} and ${limit}.` });
              return "";
       }
       return num.toFixed(7);
}

function readDate(src: Source, field: string, errors: FieldError[]): string {
       const value = src[field];
       if (isMissing(value)) {
              errors.push({ field, message: `${field} is required.` });
              return "";
       }
       if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
              errors.push({ field, message: `${field} must be a date in YYYY-MM-DD format.` });
              return "";
       }
       const text = value.trim();
       const parsed = new Date(`${text}T00:00:00.000Z`);
       // Rejects impossible dates such as 2026-02-31.
       if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
              errors.push({ field, message: `${field} is not a real calendar date.` });
              return "";
       }
       return text;
}

export function validateLongTermListingInput(body: unknown): ValidationResult {
       if (typeof body !== "object" || body === null || Array.isArray(body)) {
              return { ok: false, errors: [{ field: "body", message: "Request body must be a JSON object." }] };
       }

       const src = body as Source;
       const errors: FieldError[] = [];

       // Required by the schema (non-null columns) or confirmed as required for Feature 1.
       const title = readString(src, "title", 191, errors);
       const description = readString(src, "description", undefined, errors);
       const address = readString(src, "address", undefined, errors);
       const city = readString(src, "city", 100, errors);
       const area = readString(src, "area", 100, errors);

       let propertyType: AllowedPropertyType = "HOUSE";
       if (isMissing(src.propertyType)) {
              errors.push({ field: "propertyType", message: "propertyType is required." });
       } else if (typeof src.propertyType !== "string" || !(ALLOWED_PROPERTY_TYPES as readonly string[]).includes(src.propertyType)) {
              errors.push({ field: "propertyType", message: `propertyType must be one of: ${ALLOWED_PROPERTY_TYPES.join(", ")}.` });
       } else {
              propertyType = src.propertyType as AllowedPropertyType;
       }

       const latitude = readCoordinate(src, "latitude", 90, errors);
       const longitude = readCoordinate(src, "longitude", 180, errors);
       const price = readMoney(src, "price", { required: true, allowZero: false, maxIntegerDigits: 10 }, errors);
       const bedrooms = readInteger(src, "bedrooms", 0, INT32_MAX, true, errors);
       const bathrooms = readInteger(src, "bathrooms", 0, INT32_MAX, true, errors);
       const floorAreaSqft = readMoney(src, "floorAreaSqft", { required: true, allowZero: false, maxIntegerDigits: 8 }, errors);

       let furnished = false;
       if (typeof src.furnished === "boolean") {
              furnished = src.furnished;
       } else {
              errors.push({ field: "furnished", message: "furnished is required and must be true or false." });
       }

       const availableFrom = readDate(src, "availableFrom", errors);

       // Optional fields: validated only if the client sent them.
       const floorNumber = readInteger(src, "floorNumber", INT32_MIN, INT32_MAX, false, errors);
       const minimumLeaseMonths = readInteger(src, "minimumLeaseMonths", 1, INT32_MAX, false, errors);
       const securityDeposit = readMoney(src, "securityDeposit", { required: false, allowZero: true, maxIntegerDigits: 10 }, errors);

       if (errors.length > 0 || price === null || bedrooms === null || bathrooms === null || floorAreaSqft === null) {
              return { ok: false, errors };
       }

       return {
              ok: true,
              data: {
                     title,
                     description,
                     propertyType,
                     address,
                     city,
                     area,
                     latitude,
                     longitude,
                     price,
                     bedrooms,
                     bathrooms,
                     floorAreaSqft,
                     furnished,
                     availableFrom,
                     floorNumber,
                     minimumLeaseMonths,
                     securityDeposit,
              },
       };
}