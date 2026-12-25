import { apiRequest } from "@/shared/api/client";

type Summary = { summary: { averageRating: number | null; totalReviews: number } };

/** The average shown beside the title. A failed request simply shows no rating. */
export async function getListingRating(listingId: string) {
  try {
    const { summary } = await apiRequest<Summary>(
      `/api/v1/listings/${listingId}/reviews?limit=1`,
      null,
      { cache: "no-store" },
    );
    if (summary.averageRating === null) return null;
    return { average: summary.averageRating, count: summary.totalReviews };
  } catch {
    return null;
  }
}
