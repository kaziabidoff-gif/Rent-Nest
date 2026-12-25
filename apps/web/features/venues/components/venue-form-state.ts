/* Venue form: state shape, option lists and the mapping between listing, form state and API payload. */
import { coverImageUrl } from "@/features/listings/listing-format";
import {
  type DurationUnit,
  type ExtraChargeType,
  type Listing,
  type PricingUnit,
  type ShortTermCategory,
} from "@/features/listings/listings.types";
import { type ShortTermListingPayload } from "../venues.api";
import {
  CATEGORY_LABELS,
  CHARGE_TYPE_LABELS,
  PRICING_UNIT_LABELS,
} from "@/features/listings/listing-format";
export type ChargeRow = {
  key: number;
  name: string;
  amount: string;
  chargeType: ExtraChargeType;
  isMandatory: boolean;
};

export type FormState = {
  title: string;
  description: string;
  category: ShortTermCategory;
  address: string;
  city: string;
  area: string;
  latitude: string;
  longitude: string;
  price: string;
  pricingUnit: PricingUnit;
  sessionDurationMinutes: string;
  capacity: string;
  durationUnit: DurationUnit;
  minimumDuration: string;
  maximumDuration: string;
  checkInTime: string;
  checkOutTime: string;
  rulesText: string;
  cancellationPolicy: string;
  /** Optional https link; saved as the listing's primary ListingMedia image. */
  coverPhotoUrl: string;
  amenityIds: string[];
  extraCharges: ChargeRow[];
};

export type Intent = "draft" | "review" | "save";

export type VenueFormProps =
  | { mode: "create" }
  | { mode: "edit"; listing: Listing; onSaved: (listing: Listing, message: string) => void };

export const CATEGORY_OPTIONS = Object.keys(CATEGORY_LABELS) as ShortTermCategory[];
export const PRICING_OPTIONS = Object.keys(PRICING_UNIT_LABELS) as PricingUnit[];
export const CHARGE_OPTIONS = Object.keys(CHARGE_TYPE_LABELS) as ExtraChargeType[];

export function emptyState(): FormState {
  return {
    title: "",
    description: "",
    category: "SPORTS_TURF",
    address: "",
    city: "",
    area: "",
    latitude: "",
    longitude: "",
    price: "",
    pricingUnit: "HOUR",
    sessionDurationMinutes: "",
    capacity: "",
    durationUnit: "HOUR",
    minimumDuration: "1",
    maximumDuration: "",
    checkInTime: "",
    checkOutTime: "",
    rulesText: "",
    cancellationPolicy: "",
    coverPhotoUrl: "",
    amenityIds: [],
    extraCharges: [],
  };
}

export function stateFromListing(listing: Listing): FormState {
  const details = listing.shortTermDetails;
  return {
    title: listing.title,
    description: listing.description,
    category: details?.category ?? "SPORTS_TURF",
    address: listing.address,
    city: listing.city,
    area: listing.area ?? "",
    latitude: listing.latitude == null ? "" : String(listing.latitude),
    longitude: listing.longitude == null ? "" : String(listing.longitude),
    price: String(listing.price),
    pricingUnit: details?.pricingUnit ?? "HOUR",
    sessionDurationMinutes: details?.sessionDurationMinutes
      ? String(details.sessionDurationMinutes)
      : "",
    capacity: details ? String(details.capacity) : "",
    durationUnit: details?.durationUnit ?? "HOUR",
    minimumDuration: details?.minimumDuration ? String(details.minimumDuration) : "1",
    maximumDuration: details?.maximumDuration ? String(details.maximumDuration) : "",
    checkInTime: details?.checkInTime ?? "",
    checkOutTime: details?.checkOutTime ?? "",
    rulesText: details?.rules.join("\n") ?? "",
    cancellationPolicy: details?.cancellationPolicy ?? "",
    coverPhotoUrl: coverImageUrl(listing.media) ?? "",
    amenityIds: listing.amenities.map((amenity) => amenity.id),
    extraCharges: listing.extraCharges.map((charge, index) => ({
      key: index,
      name: charge.name,
      amount: String(charge.amount),
      chargeType: charge.chargeType,
      isMandatory: charge.isMandatory,
    })),
  };
}

export function toPayload(state: FormState): ShortTermListingPayload {
  const optional = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    title: state.title,
    description: state.description,
    category: state.category,
    address: state.address,
    city: state.city,
    area: optional(state.area),
    latitude: optional(state.latitude),
    longitude: optional(state.longitude),
    price: state.price,
    pricingUnit: state.pricingUnit,
    sessionDurationMinutes: state.pricingUnit === "SESSION" ? state.sessionDurationMinutes : null,
    capacity: state.capacity,
    durationUnit: state.durationUnit,
    // A session is booked by its own length, so its hour limits are only a formality the API still asks for.
    minimumDuration: state.pricingUnit === "SESSION" ? "1" : state.minimumDuration,
    maximumDuration:
      state.pricingUnit === "SESSION"
        ? String(Math.max(1, Math.ceil(Number(state.sessionDurationMinutes) / 60)))
        : state.maximumDuration,
    checkInTime: optional(state.checkInTime),
    checkOutTime: optional(state.checkOutTime),
    rules: state.rulesText
      .split("\n")
      .map((rule) => rule.trim())
      .filter(Boolean),
    cancellationPolicy: optional(state.cancellationPolicy),
    coverPhotoUrl: optional(state.coverPhotoUrl),
    amenityIds: state.amenityIds,
    extraCharges: state.extraCharges.map(({ name, amount, chargeType, isMandatory }) => ({
      name,
      amount,
      chargeType,
      isMandatory,
    })),
  };
}
