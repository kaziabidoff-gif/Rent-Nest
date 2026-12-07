# Project Overview — Rent & Nest

**Course:** CSE471 — System Analysis and Design
**Group:** 03 | **Section:** 04 | **Semester:** Fall 2026
**Stage:** Discovery and documentation | **Updated:** 2026-12-04

## 1. Product
Rent & Nest connects customers with property owners and venue providers. It supports long-term housing rentals and short-term venue/stay bookings through a website and a separate mobile application.

**Initial target market:** Bangladesh.

## 2. User roles
- **Customer / Tenant / Booker:** Discover listings, save favourites, inquire, arrange visits, book slots, pay where supported and review eligible experiences.
- **Property Owner / Venue Provider:** Manage listings, media, pricing and availability; handle inquiries/bookings; view analytics.
- **Administrator:** Manage access, verify providers, moderate listings/content and oversee platform activity.

## 3. Product modules

### Module 1 — Listing Management
- Long-term rental listings.
- Short-term venue and stay listings.
- Photo/video uploads.
- AI property description generator (Gemini).

### Module 2 — Discovery and Search
- Unified search, filters and favourites.
- Interactive map and coordinate engine.
- Nearby facilities and neighbourhood insights (OpenStreetMap/Overpass).
- AI chatbot assistant (Gemini).

### Module 3 — Booking and Management
- Date, time-slot and availability engine.
- Provider analytics.
- Short-term booking requests and cancellation workflow.
- Long-term rental inquiries and visit scheduler.
- Notifications and email rent reminders.
- Reviews and ratings.
- AI rental agreement analyzer (Gemini).
- AI content audit and admin moderation (Gemini).

## 4. Team allocation — latest working proposal

| Member | Three regular features | AI feature |
|---|---|---|
| Labiba Rahman | Long-term listings; media uploads; provider analytics | AI property description generator |
| Kazi Abiduzzaman | Interactive map; nearby facilities; availability engine | AI rental agreement analyzer |
| Abdullah Al Kawsar | Short-term booking/cancellation; long-term inquiries/visits; reviews | AI content audit/moderation |
| Kazi Maisha Rahman | Short-term venue/stay listings; unified search/favourites; notifications/reminders | AI chatbot assistant |

**Status:** Latest proposed allocation; do not call it formally approved until group/instructor confirmation. Authentication, profiles, provider verification and admin workflows are shared responsibilities.

## 5. Course constraints
- Each member demonstrates assigned features and completes at least one external API integration.
- Core CRUD uses the database, not hardcoded data.
- Individual version-control contribution history is required.
- The app must be responsive/mobile-friendly.
- Each member must understand and explain their implementation and make live changes during evaluation.
- AI assistance is allowed for partial code generation/debugging, but students remain responsible for understanding the work.
- CMS platforms, core PHP, Firebase, Supabase and Django are prohibited.

## 6. Confirmed decisions
- Platforms: website + separate mobile application.
- Stack: Next.js/React/TypeScript; Expo/React Native; Express/Node/TypeScript; PostgreSQL; Prisma; Clerk.
- Monorepo baseline: pnpm workspaces + Turborepo.
- Media: Cloudflare R2.
- AI: Google Gemini; email: Resend.
- Hosting baseline: Vercel (web), Render (API).
- Payment scope: online payment processing and payment records/history.
- Booking confirmation: hybrid (instant for eligible bookings; provider approval for others).
- Maps/nearby: Leaflet, OpenStreetMap, Nominatim and Overpass.
- Palette source: Figma.
- GitHub: https://github.com/kaziabidoff-gif/Rent-Nest

## 7. Open questions
- Payment gateway and supported Bangladesh payment methods.
- Which bookings are instant versus provider-approved.
- Payment timing, cancellation, expiry and refund rules.
- Whether online payments apply to short-term bookings, long-term rentals or both.
- Currency and timezone.
- Whether long-term rentals end at inquiry/visit or include in-platform transactions.
- Mobile map and styling approach.
- Exact Figma link and approved design tokens.
- Google Calendar integration approval.
- Final monorepo and deployment configuration.

## 8. Source note
This overview consolidates the latest information supplied by the Team Lead. Reconcile academic requirements and evaluation rules with the original instructor-issued documents before final submission. Keep proposed items marked until approved.
