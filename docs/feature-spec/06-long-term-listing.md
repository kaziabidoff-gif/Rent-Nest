> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Feature Spec 06: Long-Term Rental Listings (Provider Creation, Management & Map Integration)

- **Status:** Complete (Backend API, public map-coordinate integration, provider dashboard, and automated API tests implemented and verified against the Definition of Done. Live Clerk-session and database checks remain environment-dependent.)
- **Target Apps:** `apps/api` (`@rent-nest/api`), `apps/web` (`@rent-nest/web`)
- **Primary Owner:** Backend & Full-Stack Listings Lead

---

## 1. Objective & Scope
Enable verified property providers (`UserRole.PROVIDER` with an active `ProviderProfile`) to create, view, and update **Long-Term Rental Listings** (`ListingType.LONG_TERM`), while keeping public listing discovery compatible with the interactive map (`publicLatitude` / `publicLongitude` privacy coordinates and bounding-box filters).

### In Scope
1. **Backend API (`apps/api`):**
   - Runtime input validation for long-term listing payloads (`POST` and `PATCH`).
   - Atomic database persistence (`Listing` + `LongTermDetails`) via `prisma.$transaction`.
   - Provider ownership & authorization enforcement (`DRAFT` / `REJECTED` edit rules).
   - Public listing discovery (`GET /api/v1/listings` and `GET /api/v1/listings/:id`) integrated with map bounding-box queries (`north`, `south`, `east`, `west`) and public coordinate privacy (`publicLatitude`, `publicLongitude`).
   - Automated unit and HTTP route tests using `node:test`.
2. **Web Frontend (`apps/web`):**
   - Provider dashboard page(s) to create a new long-term listing, view own listings (`GET /api/v1/listings/me`), and edit existing `DRAFT` / `REJECTED` listings.
   - Public long-term listing browse/detail views integrated with the existing Next.js App Router structure.

### Out of Scope (Do Not Touch)
- Do **not** modify `apps/api/prisma/schema.prisma` or create new Prisma migrations unless explicitly instructed.
- Do **not** implement `SHORT_TERM` listing creation or booking flows in this spec.
- Do **not** add new external validation libraries (keep zero-dependency TypeScript validation in `apps/api/src/listings/validation.ts`).
- Do **not** modify `apps/mobile` files in this task.

---

## 2. Database & Privacy Rules (Aligned with `schema.prisma`)
- **Listing Type:** Always `ListingType.LONG_TERM`.
- **Default Status:** New listings must always be created with `ListingStatus.DRAFT` and `publishedAt: null`. Client-supplied `status`, `providerId`, `currency`, `listingType`, or `publishedAt` must be ignored/stripped.
- **Currency:** Defaults to `"BDT"`.
- **Coordinate Privacy Rule (Integration with Interactive Map):**
  - Providers submit exact `latitude` (`-90` to `90`) and `longitude` (`-180` to `180`).
  - On create/update, persist exact `latitude` and `longitude`, and populate `publicLatitude` and `publicLongitude` (if not separately derived, apply a small deterministic/rounded public offset or copy coordinates per project convention so map queries find the listing).
  - **Public API Serialization (`serializeListing`):** Never expose exact `latitude` or `longitude` in public endpoints (`GET /api/v1/listings`, `GET /api/v1/listings/:id`). Return `publicLatitude` and `publicLongitude` as strings (or `null`) instead.
  - **Provider Owner Serialization (`serializeProviderListing`):** Authenticated provider endpoints (`GET /api/v1/listings/me`, `POST /api/v1/listings`, `PATCH /api/v1/listings/:id`) may return both exact coordinates and public coordinates.
- **1-to-1 Subtype Integrity:** Every `LONG_TERM` listing must have an associated `LongTermDetails` record and **must not** have a `ShortTermDetails` record.

---

## 3. API Specification (`apps/api/src/listings/`)

### 3.1 Validation Rules (`apps/api/src/listings/validation.ts`)
- **Required Fields:**
  - `title`: non-empty string, max 200 chars (trimmed)
  - `description`: non-empty string, max 10,000 chars (trimmed)
  - `propertyType`: valid `PropertyType` enum (`APARTMENT`, `HOUSE`, `ROOM`, `STUDIO`, `VILLA`, `COMMERCIAL`, `LAND`)
  - `address`: non-empty string, max 500 chars (trimmed)
  - `city`: non-empty string, max 100 chars (trimmed)
  - `area`: non-empty string, max 100 chars (trimmed)
  - `latitude`: finite number/numeric string within `[-90, 90]`, normalized to 7 decimal places
  - `longitude`: finite number/numeric string within `[-180, 180]`, normalized to 7 decimal places
  - `price`: positive decimal `> 0`, up to 10 integer digits and 2 decimal places
  - `bedrooms`: non-negative integer (`>= 0`)
  - `bathrooms`: non-negative integer (`>= 0`)
  - `floorAreaSqft`: positive decimal `> 0` (up to 8 integer digits, 2 decimal places)
  - `furnished`: strict boolean (`true` or `false`)
  - `availableFrom`: valid calendar date in strict `YYYY-MM-DD` format (e.g., reject `2026-02-31`)
- **Optional Fields (default to `null` if omitted/null):**
  - `floorNumber`: integer (supports negative values like `-1` for basement and `0` for ground floor)
  - `minimumLeaseMonths`: positive integer (`>= 1`)
  - `securityDeposit`: non-negative decimal (`>= 0`, up to 2 decimal places)

### 3.2 Endpoints (`apps/api/src/listings/routes.ts` & `service.ts`)
1. **`GET /api/v1/listings` (Public)**
   - Returns `PUBLISHED` listings ordered by `publishedAt` descending (`take: 50`).
   - Supports validated query parameters:
     - `q` (search `title`, `description`, `area` case-insensitively)
     - `city` (case-insensitive contains)
     - `type` (`LONG_TERM` | `SHORT_TERM`)
     - `propertyType` (valid `PropertyType` enum)
     - `minPrice`, `maxPrice` (valid non-negative numbers)
     - `bedrooms` (non-negative integer)
     - `north`, `south`, `east`, `west` (map bounding-box coordinates filtering `publicLatitude` and `publicLongitude`; return `400 INVALID_BOUNDS` or `VALIDATION_ERROR` if partial/invalid bounds are passed).
2. **`GET /api/v1/listings/me` (Protected — `requireClerkSession`)**
   - Placed **before** `GET /api/v1/listings/:id` so `/me` is never shadowed by `/:id`.
   - Verifies the authenticated Clerk user exists in PostgreSQL with `role === "PROVIDER"` and an active `ProviderProfile` (otherwise returns `403 FORBIDDEN`).
   - Returns all non-archived `LONG_TERM` listings owned by the provider, ordered by `updatedAt` descending.
3. **`GET /api/v1/listings/:id` (Public)**
   - Returns a single `PUBLISHED` listing with `longTermDetails` / `shortTermDetails` and `media` (ordered by `sortOrder` asc).
   - Returns `404 LISTING_NOT_FOUND` if missing or not `PUBLISHED`.
4. **`POST /api/v1/listings` (Protected — `requireClerkSession`)**
   - Requires `PROVIDER` role + `ProviderProfile`.
   - Validates body via `validateLongTermListingInput` (returns `400 VALIDATION_ERROR` with `details: [{ field, message }]` on failure).
   - Creates `Listing` (`status: "DRAFT"`, `listingType: "LONG_TERM"`) and `LongTermDetails` inside `prisma.$transaction`.
   - Returns `201 Created` with serialized listing.
5. **`PATCH /api/v1/listings/:id` (Protected — `requireClerkSession`)**
   - Requires `PROVIDER` role + `ProviderProfile`.
   - Verifies listing exists, `listingType === "LONG_TERM"`, and `providerId === provider.id` (returns `404` if missing, `403` if owned by another provider).
   - Restricts edits to `DRAFT` or `REJECTED` listings (returns `409 LISTING_NOT_EDITABLE` if `PUBLISHED`, `PENDING_REVIEW`, or `ARCHIVED`).
   - Updates `Listing` and `LongTermDetails` atomically in `prisma.$transaction`.

---

## 4. Web Frontend Specification (`apps/web`)
1. **Provider Listings Dashboard (`/dashboard/listings` or `/host/listings` — align with existing web routes):**
   - Protected via Clerk (`@clerk/nextjs`).
   - Lists the provider's own long-term listings fetched from `GET /api/v1/listings/me` with status badges (`DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `REJECTED`).
   - Provides a "Create Long-Term Listing" form and an "Edit Listing" form (`PATCH /api/v1/listings/:id`) for `DRAFT`/`REJECTED` items.
   - Displays field-level validation errors returned by the API (`error.details`).
2. **Public Listing Detail & Discovery Integration:**
   - Ensure listing cards and detail pages read `publicLatitude` and `publicLongitude` (instead of removed public `latitude`/`longitude`) so they remain 100% compatible with the interactive map (`/map`).

---

## 5. Files to Create / Modify
- **Backend (`apps/api`):**
  - `apps/api/src/listings/validation.ts` (Implemented — keep & extend only if needed)
  - `apps/api/src/listings/service.ts` (Update `serializeListing` to hide exact `latitude`/`longitude` and expose `publicLatitude`/`publicLongitude`, set `publicLatitude`/`publicLongitude` on create/update, and support `north`/`south`/`east`/`west` bounds in `listPublishedListings`)
  - `apps/api/src/listings/routes.ts` (Ensure map bounds query params + `POST /`, `PATCH /:id`, `GET /me` coexist cleanly)
  - `apps/api/src/listings/listings.test.ts` (Update/expand tests for public coordinate serialization and map bounds filtering)
  - `apps/api/package.json` (`"test": "tsx --test \"src/**/*.test.ts\""`)
- **Frontend (`apps/web`):**
  - `apps/web/lib/api.ts` (Add typed client helpers for `createLongTermListing`, `updateLongTermListing`, and `getMyListings`)
  - `apps/web/app/dashboard/listings/page.tsx` (and form component(s) for creating/editing long-term listings)
- **Docs:**
  - `docs/progress-tracker.md` (Update Feature 1 / Long-Term Listings status upon completion)

---

## 6. Definition of Done (Verification Checklist)
Before marking this spec complete, Codex must verify all of the following:
1. `pnpm --filter @rent-nest/api test` passes with **0 failures**.
2. `pnpm --filter @rent-nest/api build` compiles cleanly with **0 TypeScript errors**.
3. `pnpm typecheck` passes across the **entire monorepo** (`@rent-nest/api` and `@rent-nest/web`).
4. `GET /api/v1/listings` never leaks exact `latitude` or `longitude` in JSON responses and properly filters by `north`, `south`, `east`, `west` bounds.
5. `docs/progress-tracker.md` is updated accurately to reflect completed backend, integration, and frontend work.
