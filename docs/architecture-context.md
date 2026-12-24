# Rent & Nest — Architecture Context

**Purpose:** Shared technical baseline and architecture constraints.  
**Status:** Architecture decisions confirmed unless marked OPEN.

## 1. Technology Stack

| Area | Technology | Responsibility |
|---|---|---|
| Web | Next.js, React, TypeScript | Website and web UI |
| Mobile | Expo, React Native | Separate mobile application |
| Backend | Node.js, Express.js, TypeScript | Shared API and business logic |
| Database | PostgreSQL (Neon preferred) | Primary data source |
| ORM | Prisma | Database access and migrations |
| Authentication | Clerk | Authentication and identity |
| Media | Cloudflare R2 | Images, videos and uploaded files |
| Web Maps | Leaflet, OpenStreetMap | Interactive web maps |
| Geocoding | Nominatim | Location lookup |
| Nearby Facilities | Overpass API | Nearby places and facilities |
| AI | Google Gemini API and Cloudflare Workers AI | AI-powered features |
| Email | Resend | Transactional emails |
| Payments | SSLCommerz API | Initial payment gateway candidate |
| Web Hosting | Vercel | Website deployment |
| API Hosting | Railway | Backend deployment |
| Monorepo | pnpm, Turborepo | Workspace and task management |
| Version Control | GitHub | Source code and collaboration |

Use installed package versions and official documentation. Verify API behavior before implementation.

## 2. Architecture

Use one shared Express backend and PostgreSQL database for both web and mobile clients.

- Keep Next.js and Expo as separate client applications.
- Both clients communicate with Express for application data and business operations.
- Organize backend functionality by domain.
- Separate routes, services, validation, database access and external integrations.
- Keep business logic, validation and authorization on the backend.
- Avoid unnecessary microservices and infrastructure.

```text
Web (Next.js) ──────┐
                    ├── Express API ─── Prisma ─── PostgreSQL
Mobile (Expo) ──────┘        │
                             ├── Clerk
                             ├── Cloudflare R2
                             ├── Gemini / Cloudflare Workers AI / Resend
                             ├── SSLCommerz
                             └── Nominatim / Overpass
## 3. Data Ownership and Responsibilities

- **PostgreSQL:** Source of truth for application and business data.
- **Prisma:** Database queries, schemas and migrations.
- **Clerk:** Authentication; Express enforces application roles and permissions.
- **Express:** Business logic, validation, authorization and payment verification.
- **Cloudflare R2:** File storage; PostgreSQL stores file references and metadata.
- **Gemini:** AI generation; AI output is not authoritative application data.
- **Cloudflare Workers AI:** AI Rent Price Coach explanations; listing comparisons and price statistics remain API-derived.
- **Resend:** Email delivery; notification records belong in PostgreSQL.
- **SSLCommerz:** Payment processing; Express verifies transactions and maintains payment records.
- **Map services:** External location data; application-specific records remain in PostgreSQL.

Clients must not determine authoritative business, permission or payment states.

## 4. Main Domain Modules

- Authentication, profiles and provider verification
- Long-term rental listings and media
- Short-term venue and stay listings
- Search, filters and favourites
- Maps, geocoding and nearby facilities
- Availability and booking management
- Booking cancellation and long-term rental inquiries
- Visit scheduling
- Payments and transaction history
- Reviews and ratings
- Notifications and reminders
- Provider analytics and administration
- AI property descriptions
- AI rental agreement analysis
- AI content moderation
- AI chatbot

## 5. Core Data Entities

Potential entities:

`User`, `UserProfile`, `ProviderProfile`, `Listing`, `ListingMedia`, `Property`, `Venue`, `Favourite`, `Location`, `Availability`, `Booking`, `BookingCancellation`, `RentalInquiry`, `Visit`, `Payment`, `Review`, `Notification`, `ProviderAnalytics`.

These are conceptual names, not a finalized schema. Define actual entities and relationships from feature requirements. Do not create every entity upfront.

Agree on shared API contracts and database models before parallel implementation. Use migrations for schema changes.

## 6. AI Architecture

Keep AI integrations in server-side services. The listing description, agreement analysis, and moderation features use Gemini; the AI Rent Price Coach uses Cloudflare Workers AI.

- Validate inputs and AI outputs.
- Separate prompts and model logic from UI.
- Handle errors, timeouts, quotas and invalid responses.
- Apply input limits and privacy controls.
- Store generated results when persistence is needed.
- Require user confirmation before applying important suggestions.
- Never expose AI API keys in client code.
- AI output must not bypass application validation or authorization.

## 7. Payment Architecture

Use SSLCommerz as the initial payment gateway candidate.

- Initiate transactions through Express.
- Keep payment credentials on the backend.
- Verify transactions and payment notifications using the gateway's official validation process.
- Handle duplicate notifications and requests safely using idempotency.
- Maintain payment records in PostgreSQL.
- Never store raw payment-card details.
- Keep payment and booking states consistent.
- Verify supported payment methods and integration requirements before implementation.

Detailed payment timing, cancellation, expiry and refund rules belong in feature specifications.

## 8. External Services and Platform Constraints

- Use Leaflet and OpenStreetMap for web maps.
- Use Nominatim for geocoding and Overpass for nearby facilities.
- Use a separate native-compatible map library for Expo.
- React-Leaflet is web-only; do not use it as the native map implementation.
- Follow OpenStreetMap attribution and service policies.
- Limit external API requests and handle timeouts, quotas and failures.
- Keep privileged API credentials on the backend.
- Do not assume browser APIs or web styling solutions work identically in React Native.

## 9. Security and Architecture Rules

- Enforce authentication, authorization and resource ownership on the backend.
- Verify Clerk tokens in Express.
- Never trust client-supplied roles, ownership, prices or payment states.
- Validate user input and external API responses.
- Protect payment, account and administrative operations.
- Control access to uploaded media and rental agreements.
- Never expose API keys or secrets in client applications.
- Use PostgreSQL for core CRUD; do not use hardcoded demo data as the source of truth.
- Coordinate shared schema changes and migrations.
- Do not introduce another database or microservices without a clear reason.
- Handle external-service failures safely.

## 10. Open Technical Decisions

- Exact Expo-compatible map library.
- Mobile styling solution.
- Monorepo package layout and shared package boundaries.
- API validation, versioning and documentation conventions.
- Detailed Clerk token verification and application-user mapping.
- R2 upload/download permissions, file limits and retention.
- Deployment environments, backups and monitoring.
- Detailed payment lifecycle and refund implementation.

Google Calendar integration is included in the project scope; its workflow belongs in the relevant feature specification.

**Rule:** This document defines the architecture baseline, not proof of implementation. Inspect the repository before making claims about implemented or verified functionality.