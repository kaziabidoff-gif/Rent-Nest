import {
  API_BASE_URL,
  ApiError,
  apiEnvelope,
  apiRequest,
  type FieldIssue,
  type Pagination,
} from "@/shared/api/client";
import { type ListingStatus, type ListingType } from "../listings/listings.types";
import type { VerificationStatus } from "../admin/admin.api";
import { analyticsQuery, type AnalyticsFilters } from "./format";

/** Client for /api/v1/admin/analytics. The API enforces the ADMIN role; nothing here grants access. */

export type BookingStatus =
  | "PENDING_PROVIDER"
  | "AWAITING_PAYMENT"
  | "CONFIRMED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "COMPLETED";
export type InquiryStatus = "PENDING" | "RESPONDED" | "CLOSED";
export type VisitStatus =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "RESCHEDULE_REQUESTED"
  | "RESCHEDULE_PROPOSED"
  | "CANCELLATION_REQUESTED"
  | "CANCELLED"
  | "COMPLETED";
export type Granularity = "day" | "week" | "month";

export type AnalyticsRange = {
  period: AnalyticsFilters["period"];
  from: string;
  to: string;
  granularity: Granularity;
  timeZone: string;
};

export type TrendPoint = {
  start: string;
  end: string;
  newListings: number;
  bookings: number;
  grossBookingValue: string;
  inquiries: number;
  visits: number;
  reviews: number;
  averageRating: number | null;
  favourites: number;
};

export type AnalyticsOverview = {
  range: AnalyticsRange;
  filters: { providerId: string | null; listingType: ListingType | null };
  currency: "BDT";
  listings: { total: number; byStatus: Record<ListingStatus, number>; newInRange: number };
  bookings: {
    total: number;
    byStatus: Record<BookingStatus, number>;
    grossBookingValue: string;
    conversionRate: number | null;
  };
  inquiries: { total: number; byStatus: Record<InquiryStatus, number> };
  visits: { total: number; byStatus: Record<VisitStatus, number> };
  reviews: { total: number; averageRating: number | null };
  favourites: { total: number };
  trends: TrendPoint[];
};

export type ProviderAnalyticsRow = {
  providerId: string;
  providerName: string;
  email: string;
  verificationStatus: VerificationStatus;
  listings: { total: number; published: number };
  bookings: { total: number; confirmed: number; completed: number };
  grossBookingValue: string;
  conversionRate: number | null;
  inquiries: number;
  visits: { total: number; completed: number };
  reviews: { total: number; averageRating: number | null };
  favourites: number;
};

export const analyticsApi = {
  overview: (token: string, filters: AnalyticsFilters) =>
    apiRequest<AnalyticsOverview>(
      `/api/v1/admin/analytics/overview${analyticsQuery(filters)}`,
      token,
    ),

  providers: (token: string, filters: AnalyticsFilters, page: number, limit = 10) =>
    apiEnvelope<ProviderAnalyticsRow[], { pagination: Pagination; range: AnalyticsRange }>(
      `/api/v1/admin/analytics/providers${analyticsQuery(filters, { page, limit })}`,
      token,
    ),

  /**
   * Downloads the provider CSV. It needs the Bearer token, so it is fetched (a plain link cannot send the header)
   * and handed to the browser as a file. Errors come back as the usual JSON envelope.
   */
  async providersCsv(
    token: string,
    filters: AnalyticsFilters,
  ): Promise<{ blob: Blob; filename: string }> {
    let response: Response;
    try {
      response = await fetch(
        `${API_BASE_URL}/api/v1/admin/analytics/providers.csv${analyticsQuery(filters)}`,
        { cache: "no-store", headers: { Authorization: `Bearer ${token}` } },
      );
    } catch {
      throw new ApiError(
        0,
        "NETWORK_ERROR",
        "Could not reach the Rent & Nest API. Check that it is running.",
      );
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string; message?: string; details?: FieldIssue[] };
      } | null;
      throw new ApiError(
        response.status,
        body?.error?.code ?? "REQUEST_FAILED",
        body?.error?.message ?? `Export failed (${response.status}).`,
        body?.error?.details ?? [],
      );
    }
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "provider-analytics.csv";
    return { blob: await response.blob(), filename };
  },
};
