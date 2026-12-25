import { apiRequest } from "@/shared/api/client";

export type HostRating = { averageRating: number | null; totalReviews: number };

/** Module-level so `useCardValue` sees a stable function. */
export const loadHostRating = (token: string) =>
  apiRequest<HostRating>("/api/v1/reviews/host-rating", token);
