import { apiRequest } from "@/shared/api/client";
import { formatNumber, type Lang } from "@/shared/i18n";

export type PaymentOptions = { gateway: boolean; simulated: boolean };
export type CheckoutStatus = "PENDING" | "PAID" | "REFUND_DUE" | "FAILED" | "CANCELLED" | "EXPIRED";
export type Checkout = {
  id: string;
  status: CheckoutStatus;
  amount: string;
  currency: string;
  paidAt: string | null;
  bookings: Array<{ id: string; title: string }>;
  /** Set while every booking is still held, so paying can be tried again. */
  heldUntil: string | null;
};

export const paymentsApi = {
  options: () => apiRequest<PaymentOptions>("/api/v1/payments/options", null),
  start: (token: string, bookingIds: string[]) =>
    apiRequest<{ id: string; paymentUrl: string }>("/api/v1/checkouts", token, {
      method: "POST",
      body: JSON.stringify({ bookingIds }),
    }),
  get: (token: string, id: string) => apiRequest<Checkout>(`/api/v1/checkouts/${id}`, token),
  confirmSimulated: (token: string, bookingId: string) =>
    apiRequest<{ id: string }>(`/api/v1/bookings/${bookingId}/confirm-simulated`, token, {
      method: "POST",
    }),
  /** Gives up an unpaid booking. */
  release: (token: string, bookingId: string) =>
    apiRequest<{ id: string }>(`/api/v1/bookings/${bookingId}/cancellations`, token, {
      method: "POST",
      body: JSON.stringify({}),
    }),
};

export const formatTaka = (lang: Lang, amount: string) => `৳${formatNumber(lang, Number(amount))}`;
