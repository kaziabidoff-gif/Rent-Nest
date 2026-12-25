import { apiRequest } from "../../shared/api/client";

export type HostBooking = { status: string; startAt: string; totalPrice: string; currency: string };
export type HostBookingStats = {
  pending: number;
  today: number;
  earningsThisMonth: number;
  currency: string;
};

const DHAKA_OFFSET_MS = 6 * 3_600_000;
const dhakaDay = (date: Date) =>
  new Date(date.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);

/** Counts are by Bangladesh calendar day and month. Earnings count approved and finished bookings only. */
export function summarizeHostBookings(bookings: HostBooking[], now = new Date()): HostBookingStats {
  const today = dhakaDay(now);
  const month = today.slice(0, 7);
  let earnings = 0;
  let today_ = 0;
  let pending = 0;
  for (const booking of bookings) {
    const day = dhakaDay(new Date(booking.startAt));
    if (booking.status === "PENDING_PROVIDER") pending += 1;
    if (booking.status === "CONFIRMED" && day === today) today_ += 1;
    if ((booking.status === "CONFIRMED" || booking.status === "COMPLETED") && day.startsWith(month))
      earnings += Number(booking.totalPrice) || 0;
  }
  return {
    pending,
    today: today_,
    earningsThisMonth: earnings,
    currency: bookings[0]?.currency ?? "BDT",
  };
}

/** Module-level so `useCardValue` sees a stable function. Reuses the provider bookings endpoint. */
export async function loadHostBookingStats(token: string): Promise<HostBookingStats> {
  return summarizeHostBookings(await apiRequest<HostBooking[]>("/api/v1/bookings/provider", token));
}
