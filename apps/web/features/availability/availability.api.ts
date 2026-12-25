import { API_BASE_URL, ApiError, apiRequest } from "@/shared/api/client";
import { type ListingType } from "../listings/listings.types";
import type { PriceLine } from "../bookings/components/price-lines";
import type { CalendarDay, DateKey, Slot } from "./calendar-math";

export type CalendarMode = "SLOTS" | "STAYS" | "VISITS";
export type ClosedReason = "NO_HOURS" | "PROVIDER_NOT_VERIFIED" | null;

export type ListingCalendar = {
  listingId: string;
  timezone: string;
  mode: CalendarMode;
  unit: "HOUR" | "DAY" | "NIGHT" | null;
  slotMinutes: number | null;
  fixedSession: boolean | null;
  minUnits: number | null;
  maxUnits: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  maxAdvanceDays: number;
  openForBooking: boolean;
  closedReason: ClosedReason;
  days: CalendarDay[];
};
export type DaySlots = {
  listingId: string;
  date: DateKey;
  slotMinutes: number;
  fixedSession: boolean;
  minUnits: number | null;
  maxUnits: number | null;
  openForBooking: boolean;
  closedReason: ClosedReason;
  slots: Slot[];
};
export type PriceCheck = {
  available: boolean;
  totalPrice?: string;
  currency?: string;
  lines?: PriceLine[];
  reason?: string;
};

export type WeeklyDto = { dayOfWeek: number; windows: Array<{ start: string; end: string }> };
export type BlockDto = { id: string; startAt: string; endAt: string; reason: string | null };
export type ProviderAvailability = {
  listing: { id: string; title: string; listingType: ListingType; status: string };
  timezone: string;
  weekly: WeeklyDto[];
  blocked: BlockDto[];
  hasHours: boolean;
  warnings?: { bookingsOutsideHours: number };
};
export type AgendaListing = {
  id: string;
  title: string;
  listingType: ListingType;
  hasHours: boolean;
};
export type AgendaEvent =
  | {
      kind: "BOOKING";
      id: string;
      listingId: string;
      startAt: string;
      endAt: string;
      status: string;
      guestCount: number;
      customerName: string;
    }
  | {
      kind: "BLOCK";
      id: string;
      listingId: string;
      startAt: string;
      endAt: string;
      reason: string | null;
    }
  | {
      kind: "VISIT";
      id: string;
      listingId: string;
      startAt: string;
      endAt: string;
      status: string;
    };
export type Agenda = {
  month: string;
  timezone: string;
  listings: AgendaListing[];
  events: AgendaEvent[];
};

const q = (values: Record<string, string | number>) =>
  new URLSearchParams(
    Object.entries(values).map(([key, value]) => [key, String(value)]),
  ).toString();

export const availabilityApi = {
  calendar: (listingId: string, month: string, span = 2, signal?: AbortSignal) =>
    apiRequest<ListingCalendar>(
      `/api/v1/listings/${listingId}/calendar?${q({ month, span })}`,
      null,
      { signal },
    ),
  slots: (listingId: string, date: DateKey, signal?: AbortSignal) =>
    apiRequest<DaySlots>(`/api/v1/listings/${listingId}/slots?${q({ date })}`, null, { signal }),
  price: (
    listingId: string,
    input: { startAt: string; endAt: string; guestCount: number; extraChargeIds: string[] },
    signal?: AbortSignal,
  ) =>
    apiRequest<PriceCheck>(
      `/api/v1/listings/${listingId}/availability?${q({ ...input, extraChargeIds: input.extraChargeIds.join(",") })}`,
      null,
      { signal },
    ),

  provider: (token: string, listingId: string) =>
    apiRequest<ProviderAvailability>(`/api/v1/provider/listings/${listingId}/availability`, token),
  saveWeekly: (token: string, listingId: string, days: WeeklyDto[]) =>
    apiRequest<ProviderAvailability>(
      `/api/v1/provider/listings/${listingId}/availability/weekly`,
      token,
      { method: "PUT", body: JSON.stringify({ days }) },
    ),
  addBlock: (
    token: string,
    listingId: string,
    input: { startAt: string; endAt: string; reason: string },
  ) =>
    apiRequest<BlockDto>(`/api/v1/provider/listings/${listingId}/availability/blocked`, token, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  removeBlock: async (token: string, listingId: string, blockId: string) => {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/provider/listings/${listingId}/availability/blocked/${blockId}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok)
      throw new ApiError(response.status, "REMOVE_FAILED", "Could not remove the block.");
  },
  agenda: (token: string, month: string, listingId?: string) =>
    apiRequest<Agenda>(
      `/api/v1/provider/availability/agenda?${q({ month, ...(listingId ? { listingId } : {}) })}`,
      token,
    ),

  /** Fetches the .ics with the session token and returns it as a Blob (a plain link cannot send the token). */
  async icsFile(token: string, bookingId: string): Promise<Blob> {
    const response = await fetch(`${API_BASE_URL}/api/v1/bookings/${bookingId}/calendar.ics`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok)
      throw new ApiError(response.status, "ICS_FAILED", "Could not download the calendar file.");
    return response.blob();
  },
};

/** Returns the raw response: the booking panel reacts to the error code, not only the message. */
export async function postBookingRequest(
  token: string,
  input: {
    listingId: string;
    startAt: string;
    endAt: string;
    guestCount: number;
    extraChargeIds: string[];
  },
) {
  const response = await fetch(`${API_BASE_URL}/api/v1/bookings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      // A repeated send of the same click must not create a second booking.
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await response.json().catch(() => null);
  return { ok: response.ok, body };
}
