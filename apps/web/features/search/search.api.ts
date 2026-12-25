import { ApiError, API_BASE_URL, type FieldIssue, type Pagination } from "@/shared/api/client";
import { type Listing } from "../listings/listings.types";

export type ListingPage = { data: Listing[]; pagination: Pagination };

/** Unified search: forwards the filter query string and returns one page of results with totals. */
export async function searchListings(query = ""): Promise<ListingPage> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings${query}`, { cache: "no-store" });
  const body = (await response.json().catch(() => null)) as
    | { success: true; data: Listing[]; pagination: Pagination }
    | { success: false; error?: { code?: string; message?: string; details?: FieldIssue[] } }
    | null;
  if (!response.ok || !body || body.success !== true) {
    const error = body && body.success === false ? body.error : undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "LISTINGS_UNAVAILABLE",
      error?.message ?? "Listings are temporarily unavailable.",
      error?.details ?? [],
    );
  }
  return { data: body.data, pagination: body.pagination };
}
