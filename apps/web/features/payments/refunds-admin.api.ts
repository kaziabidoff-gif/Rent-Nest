import { apiRequest } from "@/shared/api/client";

export type Refund = {
  id: string;
  amount: string;
  currency: string;
  reason: string;
  status: "PENDING" | "SUCCESS" | "FAILED";
  createdAt: string;
  guest: { name: string; email: string };
  listingTitle: string;
  bookingReference: string;
  bankTransactionId: string;
  processedBy: string | null;
  processedAt: string | null;
  note: string | null;
};

export const refundsAdminApi = {
  list: (token: string) => apiRequest<Refund[]>("/api/v1/admin/refunds", token),
  markRefunded: (token: string, id: string, note: string) =>
    apiRequest<null>(`/api/v1/admin/refunds/${id}/refunded`, token, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),
};
