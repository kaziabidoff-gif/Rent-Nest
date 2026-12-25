import type { Router } from "express";
import adminRoutes from "./admin/admin.routes";
import adminOperationsRoutes from "./admin/operations/admin-operations.routes";
import {
  createProviderAvailabilityRouter,
  createPublicAvailabilityRouter,
} from "./availability/availability.routes";
import agreementRoutes from "./agreements/agreements.routes";
import analyticsRoutes from "./analytics/analytics.routes";
import authRoutes from "./auth/auth.routes";
import aiChatbotRoutes from "./chatbot/chatbot.routes";
import bookingRoutes, { availabilityRouter } from "./bookings/bookings.routes";
import earningsRoutes from "./earnings/earnings.routes";
import {
  checkInRouter,
  hostSessionRouter,
  seatBookingRouter,
  seatCheckRouter,
} from "./experiences/experiences.routes";
import favouriteRoutes from "./favourites/favourites.routes";
import hostRoutes from "./host/host.routes";
import inquiryRoutes from "./inquiries/inquiries.routes";
import listingReportRoutes from "./listing-reports/listing-reports.routes";
import amenityRoutes from "./listings/listings.amenity-routes";
import listingRoutes from "./listings/listings.routes";
import aiDescriptionRoutes from "./ai-description/ai-description.routes";
import longTermRoutes from "./long-term/long-term.routes";
import listingMediaRoutes from "./media/media.routes";
import priceCoachRoutes from "./price-coach/price-coach.routes";
import searchRoutes from "./search/search.routes";
import { checkoutRouter, paymentRouter } from "./payments/payments.routes";
import providerListingRoutes from "./venues/venues.routes";
import locationRoutes from "./locations/locations.routes";
import matchingRoutes from "./matching/matching.routes";
import messageAdminRoutes from "./messages/messages.admin-routes";
import refundAdminRoutes from "./payments/payments.admin-routes";
import messageRoutes from "./messages/messages.routes";
import sessionMessageRoutes from "./messages/messages.session-routes";
import neighbourhoodRoutes from "./neighbourhood/neighbourhood.routes";
import remindersRoutes from "./notifications/reminders.routes";
import reviewRoutes, { publicReviewRouter } from "./reviews/reviews.routes";
import visitRoutes from "./visits/visits.routes";

/**
 * The single place where feature modules are mounted on the API.
 * A new feature adds one line here; `app.ts` never needs to change.
 * Order matters where paths overlap, so keep related mounts together.
 */
export const moduleRoutes: ReadonlyArray<readonly [path: string, router: Router]> = [
  ["/api/v1/auth", authRoutes],
  ["/api/v1/listing-reports", listingReportRoutes],
  ["/api/v1/agreements", agreementRoutes],
  ["/api/v1/listings", searchRoutes],
  // Before listingRoutes so /me is not read as a listing ID by its /:id.
  ["/api/v1/listings", longTermRoutes],
  ["/api/v1/listings", aiDescriptionRoutes],
  ["/api/v1/listings", priceCoachRoutes],
  ["/api/v1/listings", listingMediaRoutes],
  ["/api/v1/listings", listingRoutes],
  ["/api/v1/listings", availabilityRouter],
  ["/api/v1/listings", seatCheckRouter],
  ["/api/v1/provider/sessions", hostSessionRouter],
  ["/api/v1/provider/sessions", sessionMessageRoutes],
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
  ["/api/v1/conversations", messageRoutes],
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
  ["/api/v1/admin/conversations", messageAdminRoutes],
  ["/api/v1/admin/refunds", refundAdminRoutes],
  ["/api/v1/admin", adminRoutes],
  // Operations pages (bookings & payments, reports, categories, content, settings); no path overlaps adminRoutes.
  ["/api/v1/admin", adminOperationsRoutes],
  ["/api/v1", locationRoutes],
  ["/api/v1", neighbourhoodRoutes],
];
