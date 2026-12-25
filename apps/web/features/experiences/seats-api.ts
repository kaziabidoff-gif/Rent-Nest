import { apiRequest } from "../../shared/api/client";
import type { PriceLine } from "../bookings/components/price-lines";

export type SeatCheck = {
  available: boolean;
  seatsLeft?: number;
  totalPrice?: string;
  currency?: string;
  lines?: PriceLine[];
  reason?: string;
};
export type SeatRequest = { startAt: string; guestCount: number; extraChargeIds: string[] };
export type HostSession = {
  id: string;
  listing: { id: string; title: string };
  startAt: string;
  endAt: string;
  capacity: number;
  cancelled: boolean;
  confirmedSeats: number;
  heldSeats: number;
  guests: Array<{
    bookingId: string;
    reference: string;
    name: string;
    guestCount: number;
    checkedInAt: string | null;
  }>;
};
export type CheckIn =
  | {
      result: "LET_IN" | "ALREADY_USED";
      guest: { name: string; guestCount: number; extras: string[] };
      title: string;
      checkedInAt: string;
    }
  | { result: "WRONG_SESSION"; title: string; startAt: string }
  | { result: "NOT_VALID" };

export const seatsApi = {
  check: (listingId: string, input: SeatRequest, signal?: AbortSignal) => {
    const query = new URLSearchParams({
      startAt: input.startAt,
      guestCount: String(input.guestCount),
      extraChargeIds: input.extraChargeIds.join(","),
    });
    return apiRequest<SeatCheck>(`/api/v1/listings/${listingId}/seats?${query}`, null, { signal });
  },
  hold: (token: string, listingId: string, input: SeatRequest, key: string) =>
    apiRequest<{ id: string }>("/api/v1/bookings/seats", token, {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: JSON.stringify({ listingId, ...input }),
    }),
  confirm: (token: string, bookingId: string) =>
    apiRequest<{ id: string }>(`/api/v1/bookings/${bookingId}/confirm-simulated`, token, {
      method: "POST",
    }),
  release: (token: string, bookingId: string) =>
    apiRequest<{ id: string }>(`/api/v1/bookings/${bookingId}/cancellations`, token, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  complete: (token: string, bookingId: string) =>
    apiRequest<{ id: string }>(`/api/v1/bookings/${bookingId}/complete`, token, { method: "POST" }),
  checkIn: (token: string, code: string) =>
    apiRequest<CheckIn>("/api/v1/provider/check-ins", token, {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  hostSessions: (token: string) => apiRequest<HostSession[]>("/api/v1/provider/sessions", token),
  cancelSession: (token: string, sessionId: string, reason: string) =>
    apiRequest<{ cancelledBookings: number }>(
      `/api/v1/provider/sessions/${sessionId}/cancel`,
      token,
      { method: "POST", body: JSON.stringify({ reason }) },
    ),
};
