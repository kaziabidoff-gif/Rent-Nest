import { ExperienceCategory, ListingStatus } from "@prisma/client";
import { ValidationError, type FieldIssue } from "../../core/errors";
import { COVER_PHOTO_FIELD, parseCoverPhotoUrl } from "../media/media.cover-photo";
import {
  isBlank,
  isPlainObject,
  readCoordinate,
  readEnum,
  readInteger,
  readMoney,
  readString,
  rejectUnknownFields,
  type ProviderEditableStatus,
} from "../venues/venues.validation";

export type ItineraryStep = { title: string; minutes: number; text: string };

/** A complete, validated experience. `price` is per person, as a decimal string. */
export type ExperienceInput = {
  title: string;
  description: string;
  address: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  price: string;
  category: ExperienceCategory;
  durationMinutes: number;
  cutoffMinutes: number;
  maxGuests: number;
  hostStory: string;
  languages: string[];
  included: string[];
  notIncluded: string[];
  whatToBring: string[];
  restrictions: string[];
  itinerary: ItineraryStep[];
  meetingPoint: string;
};

const TEXT_LISTS = ["languages", "included", "notIncluded", "whatToBring", "restrictions"] as const;
export const EXPERIENCE_FIELDS = [
  "title",
  "description",
  "address",
  "city",
  "area",
  "latitude",
  "longitude",
  "price",
  "category",
  "durationMinutes",
  "cutoffMinutes",
  "maxGuests",
  "hostStory",
  ...TEXT_LISTS,
  "itinerary",
  "meetingPoint",
] as const;

/** A session must start and end on one Dhaka day, so 12 hours is the longest offered for now. */
const MAX_DURATION_MINUTES = 12 * 60;
const DURATION_STEP_MINUTES = 15;
/** Bookings close at least 30 minutes and at most 7 days before the start. */
const MIN_CUTOFF_MINUTES = 30;
const MAX_CUTOFF_MINUTES = 7 * 24 * 60;
const DEFAULT_CUTOFF_MINUTES = 180;
const MAX_LIST_ITEMS = 20;
const MAX_ITINERARY_STEPS = 12;

function readTextList(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  required: boolean,
): string[] {
  if (
    !isBlank(value) &&
    (!Array.isArray(value) || value.some((item) => typeof item !== "string"))
  ) {
    issues.push({ field, message: "Must be a list of text items." });
    return [];
  }
  const items = ((value as string[] | null | undefined) || [])
    .map((item) => item.trim())
    .filter(Boolean);
  if (required && items.length === 0) issues.push({ field, message: "Add at least one." });
  if (items.length > MAX_LIST_ITEMS)
    issues.push({ field, message: `At most ${MAX_LIST_ITEMS} are allowed.` });
  if (items.some((item) => item.length > 200))
    issues.push({ field, message: "Each one must be at most 200 characters." });
  return items;
}

function readItinerary(
  issues: FieldIssue[],
  value: unknown,
  durationMinutes: number | null,
): ItineraryStep[] {
  if (!Array.isArray(value) || value.length === 0) {
    issues.push({ field: "itinerary", message: "Describe at least one step." });
    return [];
  }
  if (value.length > MAX_ITINERARY_STEPS) {
    issues.push({
      field: "itinerary",
      message: `At most ${MAX_ITINERARY_STEPS} steps are allowed.`,
    });
    return [];
  }
  const steps: ItineraryStep[] = [];
  value.forEach((item: unknown, index) => {
    const prefix = `itinerary[${index}]`;
    if (!isPlainObject(item)) {
      issues.push({ field: prefix, message: "Must be an object." });
      return;
    }
    const title = readString(issues, item.title, `${prefix}.title`, {
      min: 2,
      max: 100,
      required: true,
    });
    const minutes = readInteger(issues, item.minutes, `${prefix}.minutes`, {
      min: 5,
      max: MAX_DURATION_MINUTES,
      required: true,
    });
    const text = readString(issues, item.text, `${prefix}.text`, {
      min: 1,
      max: 500,
      required: false,
    });
    if (title && minutes) steps.push({ title, minutes, text: text ?? "" });
  });
  const total = steps.reduce((sum, step) => sum + step.minutes, 0);
  if (steps.length === value.length && durationMinutes !== null && total > durationMinutes) {
    issues.push({
      field: "itinerary",
      message: `The steps add up to ${total} minutes, longer than the experience (${durationMinutes}).`,
    });
  }
  return steps;
}

/** Validates a complete experience. Throws ValidationError with every problem found. */
export function parseExperience(raw: Record<string, unknown>): ExperienceInput {
  const issues: FieldIssue[] = [];
  const text = (field: string, min: number, max: number) =>
    readString(issues, raw[field], field, { min, max, required: true });

  const title = text("title", 5, 191);
  const description = text("description", 20, 5000);
  const address = text("address", 5, 500);
  const city = text("city", 2, 100);
  const area = text("area", 2, 100);
  const latitude = readCoordinate(issues, raw.latitude, "latitude", 90);
  const longitude = readCoordinate(issues, raw.longitude, "longitude", 180);
  if (
    (latitude === null || longitude === null) &&
    !issues.some((issue) => issue.field === "latitude" || issue.field === "longitude")
  ) {
    issues.push({ field: "latitude", message: "Set the meeting point on the map." });
  }
  const price = readMoney(issues, raw.price, "price", true);
  const category = readEnum(issues, raw.category, "category", Object.values(ExperienceCategory));
  const durationMinutes = readInteger(issues, raw.durationMinutes, "durationMinutes", {
    min: 30,
    max: MAX_DURATION_MINUTES,
    required: true,
  });
  if (durationMinutes !== null && durationMinutes % DURATION_STEP_MINUTES !== 0) {
    issues.push({
      field: "durationMinutes",
      message: `Use steps of ${DURATION_STEP_MINUTES} minutes.`,
    });
  }
  const cutoffMinutes = isBlank(raw.cutoffMinutes)
    ? DEFAULT_CUTOFF_MINUTES
    : readInteger(issues, raw.cutoffMinutes, "cutoffMinutes", {
        min: MIN_CUTOFF_MINUTES,
        max: MAX_CUTOFF_MINUTES,
        required: true,
      });
  const maxGuests = readInteger(issues, raw.maxGuests, "maxGuests", {
    min: 1,
    max: 100,
    required: true,
  });
  const hostStory = text("hostStory", 20, 2000);
  const meetingPoint = text("meetingPoint", 5, 1000);
  const [languages, included, notIncluded, whatToBring, restrictions] = TEXT_LISTS.map((field) =>
    readTextList(issues, raw[field], field, field === "languages"),
  );
  const itinerary = readItinerary(issues, raw.itinerary, durationMinutes);

  if (
    issues.length > 0 ||
    !title ||
    !description ||
    !address ||
    !city ||
    !area ||
    latitude === null ||
    longitude === null ||
    !price ||
    !category ||
    durationMinutes === null ||
    cutoffMinutes === null ||
    maxGuests === null ||
    !hostStory ||
    !meetingPoint
  )
    throw new ValidationError(issues);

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
    durationMinutes,
    cutoffMinutes,
    maxGuests,
    hostStory,
    languages,
    included,
    notIncluded,
    whatToBring,
    restrictions,
    itinerary,
    meetingPoint,
  };
}

/** Splits a request body into listing fields, status and cover photo, refusing anything unknown. */
function splitBody<S extends ListingStatus>(body: unknown, allowedStatuses: readonly S[]) {
  if (!isPlainObject(body))
    throw new ValidationError([{ field: "body", message: "Request body must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  rejectUnknownFields(issues, body, [...EXPERIENCE_FIELDS, COVER_PHOTO_FIELD, "status"]);
  const status =
    body.status === undefined ? null : readEnum(issues, body.status, "status", allowedStatuses);
  const { status: _status, [COVER_PHOTO_FIELD]: rawCover, ...fields } = body;
  const cover = parseCoverPhotoUrl(rawCover);
  if (cover.issue) issues.push({ field: COVER_PHOTO_FIELD, message: cover.issue });
  if (issues.length > 0) throw new ValidationError(issues);
  return {
    fields,
    status,
    coverPhotoUrl: rawCover === undefined ? undefined : (cover.value ?? null),
  };
}

export function parseCreateExperienceRequest(body: unknown): {
  experience: ExperienceInput;
  status: "DRAFT" | "PENDING_REVIEW";
  coverPhotoUrl: string | null;
} {
  const { fields, status, coverPhotoUrl } = splitBody(body, [
    ListingStatus.DRAFT,
    ListingStatus.PENDING_REVIEW,
  ] as const);
  return {
    experience: parseExperience(fields),
    status: status ?? ListingStatus.DRAFT,
    coverPhotoUrl: coverPhotoUrl ?? null,
  };
}

export type UpdateExperienceRequest = {
  /** Fields present in the body (validated together with the stored ones later). */
  changes: Record<string, unknown>;
  status: ProviderEditableStatus | null;
  /** undefined = leave the cover photo alone; null = remove it. */
  coverPhotoUrl: string | null | undefined;
};

export function parseUpdateExperienceRequest(body: unknown): UpdateExperienceRequest {
  const { fields, status, coverPhotoUrl } = splitBody(body, [
    ListingStatus.DRAFT,
    ListingStatus.PENDING_REVIEW,
    ListingStatus.ARCHIVED,
  ] as const);
  if (Object.keys(fields).length === 0 && status === null && coverPhotoUrl === undefined) {
    throw new ValidationError([
      { field: "body", message: "Provide at least one field to update." },
    ]);
  }
  return { changes: fields, status, coverPhotoUrl };
}
