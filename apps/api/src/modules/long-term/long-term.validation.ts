import { PropertyType } from "@prisma/client";

export type LongTermListingInput = {
  title: string;
  description: string;
  propertyType: PropertyType;
  address: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  price: string;
  bedrooms: number;
  bathrooms: number;
  floorAreaSqft: string;
  furnished: boolean;
  availableFrom: Date;
  floorNumber: number | null;
  minimumLeaseMonths: number | null;
  securityDeposit: string | null;
};

export type ValidationIssue = { field: string; message: string };
export type ValidationResult = { data?: LongTermListingInput; errors: ValidationIssue[] };

const propertyTypes = new Set<string>(Object.values(PropertyType));
function decimal(
  value: unknown,
  field: string,
  maxInteger: number,
  positive: boolean,
  errors: ValidationIssue[],
  nullable = false,
): string | null | undefined {
  if ((value === null || value === undefined || value === "") && nullable) return null;
  const text = String(value ?? "").trim();
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(text);
  const number = Number(text);
  if (
    !match ||
    !Number.isFinite(number) ||
    (positive ? number <= 0 : number < 0) ||
    (match[1]?.length ?? 0) > maxInteger
  ) {
    errors.push({
      field,
      message: positive
        ? "Enter a valid positive amount with up to two decimal places."
        : "Enter a valid non-negative amount with up to two decimal places.",
    });
    return undefined;
  }
  return number.toFixed(2);
}

function text(value: unknown, field: string, max: number, errors: ValidationIssue[]): string {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result) errors.push({ field, message: "This field is required." });
  else if (result.length > max)
    errors.push({ field, message: `Must be ${max} characters or fewer.` });
  return result;
}

function numeric(
  value: unknown,
  field: string,
  min: number,
  max: number,
  errors: ValidationIssue[],
): number {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  if (!Number.isFinite(number) || number < min || number > max)
    errors.push({ field, message: `Enter a number between ${min} and ${max}.` });
  return Number.isFinite(number) ? Number(number.toFixed(7)) : 0;
}

function integer(
  value: unknown,
  field: string,
  min: number,
  errors: ValidationIssue[],
  nullable = false,
  max = 2147483647,
): number | null | undefined {
  if ((value === null || value === undefined || value === "") && nullable) return null;
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  if (!Number.isInteger(number) || number < min || number > max) {
    errors.push({ field, message: `Enter a whole number between ${min} and ${max}.` });
    return undefined;
  }
  return number;
}

export function validateLongTermListingInput(value: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  const input = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const title = text(input.title, "title", 191, errors);
  const description = text(input.description, "description", 10000, errors);
  const address = text(input.address, "address", 500, errors);
  const city = text(input.city, "city", 100, errors);
  const area = text(input.area, "area", 100, errors);
  const propertyType =
    typeof input.propertyType === "string" && propertyTypes.has(input.propertyType)
      ? (input.propertyType as PropertyType)
      : undefined;
  if (!propertyType)
    errors.push({ field: "propertyType", message: "Choose a valid property type." });
  const latitude = numeric(input.latitude, "latitude", -90, 90, errors);
  const longitude = numeric(input.longitude, "longitude", -180, 180, errors);
  const price = decimal(input.price, "price", 10, true, errors);
  const bedrooms = integer(input.bedrooms, "bedrooms", 0, errors);
  const bathrooms = integer(input.bathrooms, "bathrooms", 0, errors);
  const floorAreaSqft = decimal(input.floorAreaSqft, "floorAreaSqft", 8, true, errors);
  const furnished = input.furnished;
  if (typeof furnished !== "boolean")
    errors.push({ field: "furnished", message: "Choose whether the property is furnished." });
  const dateText = typeof input.availableFrom === "string" ? input.availableFrom : "";
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  const availableFrom = dateMatch ? new Date(`${dateText}T00:00:00.000Z`) : new Date(NaN);
  if (
    !dateMatch ||
    Number.isNaN(availableFrom.getTime()) ||
    availableFrom.toISOString?.().slice(0, 10) !== dateText
  )
    errors.push({ field: "availableFrom", message: "Enter a valid date in YYYY-MM-DD format." });
  const floorNumber = integer(
    input.floorNumber,
    "floorNumber",
    -2147483648,
    errors,
    true,
    2147483647,
  );
  const minimumLeaseMonths = integer(
    input.minimumLeaseMonths,
    "minimumLeaseMonths",
    1,
    errors,
    true,
  );
  const securityDeposit = decimal(
    input.securityDeposit,
    "securityDeposit",
    10,
    false,
    errors,
    true,
  );
  if (
    errors.length ||
    !propertyType ||
    price === undefined ||
    bedrooms === undefined ||
    bathrooms === undefined ||
    floorAreaSqft === undefined ||
    typeof furnished !== "boolean" ||
    Number.isNaN(availableFrom.getTime()) ||
    floorNumber === undefined ||
    minimumLeaseMonths === undefined ||
    securityDeposit === undefined
  )
    return { errors };
  return {
    errors,
    data: {
      title,
      description,
      propertyType,
      address,
      city,
      area,
      latitude,
      longitude,
      price: price as string,
      bedrooms: bedrooms as number,
      bathrooms: bathrooms as number,
      floorAreaSqft: floorAreaSqft as string,
      furnished,
      availableFrom,
      floorNumber: floorNumber as number | null,
      minimumLeaseMonths: minimumLeaseMonths as number | null,
      securityDeposit: securityDeposit as string | null,
    },
  };
}
