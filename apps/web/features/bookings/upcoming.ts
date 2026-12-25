import { apiRequest } from "@/shared/api/client";

type Booked = { status: string; endAt: string };

const STILL_ON = ["PENDING_PROVIDER", "AWAITING_PAYMENT", "CONFIRMED"];

/** Bookings that are still going to happen, or are happening now. */
export const countUpcoming = (bookings: Booked[], now = new Date()) =>
  bookings.filter((booking) => STILL_ON.includes(booking.status) && new Date(booking.endAt) > now)
    .length;

export const loadUpcomingCount = async (token: string) =>
  countUpcoming(await apiRequest<Booked[]>("/api/v1/bookings", token));
