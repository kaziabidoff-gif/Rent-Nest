# Architecture Context — Rent & Nest

**Purpose:** Stable technical baseline and architecture constraints.
**Status:** Baseline; unresolved choices remain OPEN | **Updated:** 2026-12-04

## 1. Technology baseline

| Area | Technology |
|---|---|
| Web | Next.js, React, TypeScript |
| Mobile | Expo, React Native |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL (Neon preferred) |
| ORM | Prisma |
| Authentication | Clerk |
| Media | Cloudflare R2 |
| Web maps | Leaflet + OpenStreetMap |
| Geocoding | Nominatim |
| Nearby facilities | Overpass API |
| AI | Google Gemini API |
| Email | Resend API |
| Web hosting | Vercel |
| API hosting | Render |
| Monorepo | pnpm workspaces + Turborepo |
| Version control | GitHub |

## 2. High-level architecture

- Web and mobile are separate client applications.
- Both clients use the Express API for application data and business operations.
- Clerk provides authentication and session identity.
- Express verifies authenticated requests and enforces application roles and permissions.
- PostgreSQL is the application data source of truth; Prisma is the data-access layer.
- Cloudflare R2 stores media. The API controls authorization and issues appropriately scoped upload/access instructions.
- Call privileged external services from the backend when credentials or secrets are required.

```text
Web (Next.js) ─────┐
                   ├── Express API ─── Prisma ─── PostgreSQL
Mobile (Expo) ─────┘        │
                            ├── Clerk
                            ├── Cloudflare R2
                            ├── Gemini / Resend
                            ├── Nominatim / Overpass
                            └── Payment provider (OPEN)
```

## 3. Architecture rules
- Keep business logic, validation and authorization in the backend.
- Never expose secret keys in client bundles.
- Enforce role and resource ownership on the server; hiding UI controls is not authorization.
- Use database-backed CRUD for core features.
- Agree on shared API contracts and data models before parallel implementation.
- Use migrations for schema changes and coordinate shared schema ownership.
- Validate external API responses; handle timeouts, quotas and failures.
- Keep web-only and native-mobile capabilities separate where required.

## 4. Platform constraints
- React-Leaflet is web-only; it is not the native Expo map implementation.
- Choose a compatible mobile map approach before implementing mobile maps.
- Tailwind CSS does not work in React Native exactly as it does in browser CSS; select and document the mobile styling integration.
- Do not assume an iOS/Android simulator can run inside the development Docker setup. Expo may need to run on the host or a physical device.

## 5. Confirmed decisions
- Initial target market: Bangladesh.
- Media storage: Cloudflare R2.
- Payment scope: online payment processing plus payment records/history.
- Booking confirmation: hybrid; eligible bookings may be instant, others require provider approval.
- Design palette source: Figma.
- Repository: https://github.com/kaziabidoff-gif/Rent-Nest

## 6. Open architecture decisions
- Payment gateway, supported payment methods, webhook design and payment lifecycle.
- Booking eligibility, payment timing, cancellation, expiry and refund rules.
- Currency and timezone.
- Expo-compatible map library and mobile styling solution.
- Monorepo package layout and shared package boundaries.
- API validation, versioning and documentation conventions.
- Clerk token verification and application-user/role mapping.
- R2 bucket access, signed upload/download flow, file limits and retention.
- Deployment environments, backups, monitoring and free-tier constraints.
- Whether Google Calendar integration is permitted and needed.

## 7. External-service cautions
- Follow OpenStreetMap tile and Nominatim policies; provide attribution and avoid abusive request patterns.
- Bound Overpass queries and handle timeouts/failures.
- Apply Gemini quotas, input limits, privacy controls and safe error handling.
- Verify payment webhooks server-side and use idempotency to prevent duplicate processing.
- Never store raw payment-card details.
- Define access, retention and deletion rules for uploaded rental agreements.

**Rule:** This is a baseline, not proof of implementation. Verify the repository before making code-state assumptions.
