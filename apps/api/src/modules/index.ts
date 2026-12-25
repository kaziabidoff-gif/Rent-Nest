import type { Router } from "express";
import adminRoutes from "./admin/routes";
import adminOperationsRoutes from "./admin-operations/routes";
import {
  createProviderAvailabilityRouter,
  createPublicAvailabilityRouter,
} from "./availability/routes";
import agreementRoutes from "./agreements/routes";
import analyticsRoutes from "./analytics/routes";
import authRoutes from "./auth/routes";
import aiChatbotRoutes from "./chatbot/ai-chatbot.routes";
import bookingRoutes, { availabilityRouter } from "./bookings/routes";
import earningsRoutes from "./earnings/routes";
import {
  checkInRouter,
  hostSessionRouter,
  seatBookingRouter,
  seatCheckRouter,
} from "./sessions/routes";
import favouriteRoutes from "./favourites/routes";
import hostRoutes from "./host/routes";
import inquiryRoutes from "./inquiries/routes";
import amenityRoutes from "./listings/amenity-routes";
import listingRoutes from "./listings/routes";
import { checkoutRouter, paymentRouter } from "./payments/routes";
import providerListingRoutes from "./listings/provider-routes";
import locationRoutes from "./locations/routes";
import matchingRoutes from "./matching/routes";
import neighbourhoodRoutes from "./neighbourhood/routes";
import remindersRoutes from "./reminders/feature4-notifications.routes";
import reviewRoutes, { publicReviewRouter } from "./reviews/routes";
import visitRoutes from "./visits/routes";

/**
 * The single place where feature modules are mounted on the API.
 * A new feature adds one line here; `app.ts` never needs to change.
 * Order matters where paths overlap, so keep related mounts together.
 */
export const moduleRoutes: ReadonlyArray<readonly [path: string, router: Router]> = [
  ["/api/v1/auth", authRoutes],
  ["/api/v1/agreements", agreementRoutes],
  ["/api/v1/listings", listingRoutes],
  ["/api/v1/listings", availabilityRouter],
  ["/api/v1/listings", seatCheckRouter],
  ["/api/v1/provider/sessions", hostSessionRouter],
  ["/api/v1/provider/check-ins", checkInRouter],
  ["/api/v1/provider/earnings", earningsRoutes],
  ["/api/v1/bookings", seatBookingRouter],
  ["/api/v1/checkouts", checkoutRouter],
  ["/api/v1/payments", paymentRouter],
  ["/api/v1/listings", createPublicAvailabilityRouter()],
  ["/api/v1/bookings", bookingRoutes],
  ["/api/v1", publicReviewRouter],
  ["/api/v1/reviews", reviewRoutes],
  ["/api/v1/inquiries", inquiryRoutes],
  ["/api/v1/visits", visitRoutes],
  ["/api/v1/provider", createProviderAvailabilityRouter()],
  ["/api/v1/provider/listings", providerListingRoutes],
  ["/api/v1/amenities", amenityRoutes],
  ["/api/v1/favourites", favouriteRoutes],
  ["/api/v1/matching", matchingRoutes],
  ["/api/chat", aiChatbotRoutes],
  ["/api", remindersRoutes],
  ["/api/v1/host", hostRoutes],
  // Before the general admin router so /api/v1/admin/analytics is handled here and not checked twice.
  ["/api/v1/admin/analytics", analyticsRoutes],
  ["/api/v1/admin", adminRoutes],
  // Operations pages (bookings & payments, reports, categories, content, settings); no path overlaps adminRoutes.
  ["/api/v1/admin", adminOperationsRoutes],
  ["/api/v1", locationRoutes],
  ["/api/v1", neighbourhoodRoutes],
];
