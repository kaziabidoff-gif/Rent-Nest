import { getFavourites } from "@/features/favourites/favourites.api";
import { messagesApi } from "@/features/messages/messages.api";
import { feature4Api } from "@/features/notifications/notifications.api";
import { apiRequest } from "@/shared/api/client";

export type ComingBooking = {
  id: string;
  status: string;
  startAt: string;
  endAt: string;
  listing: { title: string };
};

const STILL_ON = ["PENDING_PROVIDER", "AWAITING_PAYMENT", "CONFIRMED"];

/** Real numbers for the guest dashboard. A part that fails to load shows nothing, not a zero. */
export async function loadGuestHome(token: string) {
  const [bookings, saved, alerts, messages] = await Promise.allSettled([
    apiRequest<ComingBooking[]>("/api/v1/bookings", token),
    getFavourites(token),
    feature4Api.list(token),
    messagesApi.unreadCounts(token),
  ]);
  const now = new Date();
  return {
    coming:
      bookings.status === "fulfilled"
        ? bookings.value
            .filter((item) => STILL_ON.includes(item.status) && new Date(item.endAt) > now)
            .sort((first, second) => first.startAt.localeCompare(second.startAt))
        : null,
    saved: saved.status === "fulfilled" ? saved.value.length : null,
    alerts: alerts.status === "fulfilled" ? alerts.value.unread : null,
    messages: messages.status === "fulfilled" ? messages.value.guest : null,
  };
}

export type GuestHome = Awaited<ReturnType<typeof loadGuestHome>>;
