/* Experience form: state shape and the mapping between listing, form state and API payload. */
import { coverImageUrl } from "@/features/listings/listing-format";
import { type ExperienceCategory, type Listing } from "@/features/listings/listings.types";
import { type ExperiencePayload } from "../experiences.api";

export type StepRow = { key: number; title: string; minutes: string; text: string };
/** The API's text lists are edited as one item per line. */
export const LIST_FIELDS = [
  "languages",
  "included",
  "notIncluded",
  "whatToBring",
  "restrictions",
] as const;
type ListField = (typeof LIST_FIELDS)[number];

export type ExperienceFormState = Omit<
  ExperiencePayload,
  ListField | "itinerary" | "coverPhotoUrl"
> &
  Record<ListField, string> & { itinerary: StepRow[]; coverPhotoUrl: string };

export const CUTOFF_OPTIONS: ReadonlyArray<readonly [minutes: string, label: string]> = [
  ["30", "30 minutes before"],
  ["180", "3 hours before"],
  ["720", "12 hours before"],
  ["1440", "1 day before"],
  ["4320", "3 days before"],
  ["10080", "7 days before"],
];

export function emptyExperience(): ExperienceFormState {
  return {
    title: "",
    description: "",
    category: "FOOD" as ExperienceCategory,
    address: "",
    city: "Dhaka",
    area: "",
    latitude: "",
    longitude: "",
    price: "",
    durationMinutes: "120",
    cutoffMinutes: "180",
    maxGuests: "",
    hostStory: "",
    languages: "Bangla",
    included: "",
    notIncluded: "",
    whatToBring: "",
    restrictions: "",
    itinerary: [{ key: 0, title: "", minutes: "", text: "" }],
    meetingPoint: "",
    coverPhotoUrl: "",
  };
}

export function experienceFromListing(listing: Listing): ExperienceFormState {
  const details = listing.experienceDetails;
  if (!details) return emptyExperience();
  return {
    title: listing.title,
    description: listing.description,
    category: details.category,
    address: listing.address,
    city: listing.city,
    area: listing.area ?? "",
    latitude: listing.latitude == null ? "" : String(listing.latitude),
    longitude: listing.longitude == null ? "" : String(listing.longitude),
    price: String(listing.price),
    durationMinutes: String(details.durationMinutes),
    cutoffMinutes: String(details.cutoffMinutes),
    maxGuests: String(details.maxGuests),
    hostStory: details.hostStory,
    languages: details.languages.join("\n"),
    included: details.included.join("\n"),
    notIncluded: details.notIncluded.join("\n"),
    whatToBring: details.whatToBring.join("\n"),
    restrictions: details.restrictions.join("\n"),
    itinerary: details.itinerary.map((step, key) => ({
      key,
      title: step.title,
      minutes: String(step.minutes),
      text: step.text,
    })),
    meetingPoint: details.meetingPoint ?? "",
    coverPhotoUrl: coverImageUrl(listing.media) ?? "",
  };
}

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export function experiencePayload(state: ExperienceFormState): ExperiencePayload {
  return {
    ...state,
    languages: lines(state.languages),
    included: lines(state.included),
    notIncluded: lines(state.notIncluded),
    whatToBring: lines(state.whatToBring),
    restrictions: lines(state.restrictions),
    itinerary: state.itinerary.map(({ title, minutes, text }) => ({ title, minutes, text })),
    coverPhotoUrl: state.coverPhotoUrl.trim() || null,
  };
}
