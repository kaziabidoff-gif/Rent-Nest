# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
Module 1 — Short-Term Venue & Stay Listings (branch `maisha/short-term-venue-listings`)
Now: Module 2 — Unified Search, Filters & Favourites (branch `maisha/search-filters-favourites`, started 2026-12-12). Step 1 (merge of `features/interactive-map`) is done; Steps 2–6 are pending. **Update 2026-12-12:** Steps 2–6 are done (search API, favourites API, filter/favourites UI, checks and `docs/MAISHA_MODULE2_WALKTHROUGH.md`); browser testing of signed-in favourites is still pending.

## Current Goal
Let providers create, edit, submit for review and archive short-term venue/stay listings, and show full short-term details on the public listing page. Booking, payments, availability slots and admin approval are explicitly out of scope.

## Completed
- **Module 2 (2026-12-12):** unified search on `GET /api/v1/listings` (`apps/api/src/listings/search.ts`): `q`, `city`, `area`, `type`, `category` (list), `propertyType`, `minPrice`/`maxPrice`, `minCapacity`, `bedrooms`, `amenities` (all must match, max 10), `sort` (`newest`/`price_asc`/`price_desc`, allow-listed, `id` tie-breaker), `page`/`limit` (default 20, max 50), map bounds. Response `{ success, data, pagination: { page, limit, total, totalPages } }`; invalid filters → 400 `VALIDATION_ERROR` with field details. Only PUBLISHED listings.
- **Module 2:** favourites API at `/api/v1/favourites` (`apps/api/src/favourites/`): `GET` (published only, newest first, max 200), `POST /:listingId` (201 new / 200 already saved; 404 for unpublished, unknown or malformed IDs), `DELETE /:listingId` (idempotent). `requireClerkSession` + `bootstrapUser`; the user ID always comes from the session. Uses the existing `Favorite` model; no migration.
- **Module 2:** web `/listings` filter bar + "More filters" drawer (URL-synced GET form, active-filter badge, result count, Previous/Next, Clear all, validation message); `/dashboard` search sends Location/Type/Category, and all six category tiles map to real filters; shared `ListingCard` with a heart button; labelled heart on the detail page; `FavouritesProvider` (one load, optimistic toggle with rollback and message); `/favourites` page; "Saved" nav link. `getMapListings` requests `limit=50` to keep the map's previous result count.
- **Module 2:** tests: `search.test.ts` (15), 4 new search route tests in `routes.test.ts`, `favourites/routes.test.ts` (7). `isUuid` moved to `apps/api/src/lib/uuid.ts` (no DB import, so pure modules stay unit-testable).
- Added `@clerk/express` to `apps/api` and updated the pnpm lockfile.
- Registered Clerk `clerkMiddleware()` while preserving `/health` and `/health/ready` as public endpoints.
- Added protected `POST /api/v1/auth/bootstrap` and `GET /api/v1/auth/me` routes.
- Added Clerk-to-`User.clerkUserId` mapping, verified-email validation, CUSTOMER assignment for new users, inactive-user rejection, duplicate-email conflict handling, and concurrent bootstrap recovery.
- Added safe Clerk placeholders in `apps/api/.env.example`.
- Added `apps/web` Next.js application with responsive landing, navigation, listing search/results, listing details and Clerk sign-in/sign-up routes.
- Added public published-listing API reads at `GET /api/v1/listings` and `GET /api/v1/listings/:id`, backed by Prisma and restricted to published records.
- Added safe web placeholders in `apps/web/.env.example` and wired the root workspace to build/typecheck the web app through Turborepo.
- Fixed the Clerk runtime boundary by always wrapping the complete App Router tree in `ClerkProvider`; verified path-based `/sign-in` and `/sign-up` component configuration and confirmed a single Clerk dependency chain.
- Upgraded the web integration to Clerk Core 3 with the official `pnpm dlx @clerk/upgrade --dir=./apps/web` CLI. `@clerk/nextjs` is now `7.12.2`; the CLI moved `ClerkProvider` inside `<body>` as required by the current Next.js integration.
- Confirmed the workspace uses one version each of `@clerk/nextjs` `7.12.2`, `@clerk/express` `2.1.105`, `@clerk/backend` `3.36.2`, `@clerk/react` `6.20.1`, and `@clerk/shared` `4.53.0`.
- Added Core 3 client session handling in `apps/web/app/components/auth-status.tsx`: `useAuth()`/`useUser()` loading and signed-in states, Bearer-token POST to `/api/v1/auth/bootstrap`, visible backend bootstrap errors, Account link and Sign out action.
- Added `/profile`, Core 3 fallback redirects for sign-in/sign-up, and preserved the Express `getAuth()` verification plus `User.clerkUserId` bootstrap/role mapping without schema or production-data changes.
- Added authenticated `/dashboard` Explore UI with welcome content, responsive search, six category links, backend-backed featured/popular listing sections, and loading, empty and API-error states.
- Changed Clerk sign-in and sign-up fallback redirects to `/dashboard` after successful authentication.
- **Module 1 (2026-12-11), schema:** added `ShortTermCategory`, `PricingUnit` and `ExtraChargeType` enums; added `category`, `pricingUnit`, `sessionDurationMinutes`, `rules`, `cancellationPolicy` to `ShortTermDetails` and made `capacity` required; added `ListingExtraCharge` model. Prisma client regenerated.
- **Module 1, migration APPLIED to Neon (2026-12-12):** `apps/api/prisma/migrations/20261211000000_short_term_venue_listings/migration.sql` (approved by team lead). Runs in one explicit transaction; adds `category`/`pricing_unit` as nullable, backfills existing rows, then adds NOT NULL, CHECK constraints (capacity > 0, duration ≤ 2 days, min ≤ max, charge amount ≥ 0), the `listing_extra_charges` table and 18 idempotent facility rows.
- **Module 1, API:** added `apps/api/src/listings/{errors,validation,serializers,provider-service,provider-routes,amenity-routes}.ts`. New routes: `GET/POST /api/v1/provider/listings[/short-term]`, `GET/PATCH /api/v1/provider/listings/:id`, public `GET /api/v1/amenities`. Public listing routes now return `shortTermDetails`, `extraCharges`, sorted `amenities` and all `media` (no `storageKey`); Decimal fields are JSON numbers. Added a JSON error handler in `app.ts` for malformed bodies.
- **Module 1, web:** `/provider/venues`, `/provider/venues/new`, `/provider/venues/[id]/edit` (create, draft, submit for review, edit, archive with confirmation); `/listings/[id]` shows category, dynamic price unit, capacity, duration limits, session length, extra charges, facilities, rules, cancellation policy and image gallery; listing cards show the correct price unit; header has a "My venues" link. `lib/api.ts` rewritten with full types and provider client functions; labels/formatting in `lib/listing-format.ts`.
- **Module 1, docs:** `docs/MAISHA_WALKTHROUGH.md` added.
- **Module 1, listing photos (2026-12-13):** no schema change; uses the existing `ListingMedia` model.
  - Seed: `apps/api/prisma/seed-media.ts` + `apps/api/prisma/seed.ts` add one idempotent cover per seeded **short-term** listing only (`b1000000-…-0007` Event Space in Gulshan, `…-0008` Furnished Short Stay in Banani; long-term listings are never seeded, and a `listingType` check skips anything that is not `SHORT_TERM`): `mediaType IMAGE`, `isPrimary true`, `displayOrder 0`, `storageKey seed/<listingId>/cover.jpg`, verified Unsplash `fileUrl` (HTTP 200 image/jpeg). Upserts by `storageKey`; if a listing already has another primary photo, the seed photo is added after it instead of replacing it. New scripts: `pnpm --filter @rent-nest/api db:seed` and `test` (same lines as `features/interactive-map`).
  - API: optional `coverPhotoUrl` on `POST /provider/listings/short-term` and `PATCH /provider/listings/:id` (https only, ≤ 2048 chars, no credentials/whitespace; `null` or empty clears it). Logic in `apps/api/src/listings/cover-photo.ts`. URL covers are stored as `external/<listingId>/cover-<uuid>`; a new URL never overwrites an uploaded (R2) cover: it becomes the primary at `displayOrder 0` and the other rows move down one. Clearing removes only `external/` rows. A cover change counts as a content edit (published → `PENDING_REVIEW`). Public and provider reads order media `isPrimary` first, then `displayOrder`, then `createdAt`.
  - Web: "Cover photo URL" field with live preview on the venue create/edit form; `ListingPhoto` (`apps/web/app/components/listing-photo.tsx`) shows the cover on `/listings` and `/dashboard` cards, and the detail page hero uses it; all fall back to the green gradient when there is no image. Cover = primary IMAGE, else first IMAGE (`coverImageUrl` in `lib/api.ts`; videos are never used as a cover).
  - Tests: `apps/api/src/listings/cover-photo.test.ts` (11 tests: URL parsing, plan cases, request parsing).

## In Progress
- **Module 2 — browser verification pending:** the signed-out heart → sign-in redirect and signed-in save/un-save, `/favourites` and two-account privacy (walkthrough steps 5–9) were not run with a real Clerk session. API checks (read-only, against Neon) and server-rendered page checks were run.
- **Module 2 — known limits:** price range compares stored prices across units (UI warns); keyword search uses `contains` (no trigram index); favourites list has no pagination (max 200); the mobile app's categories and Saved tab are unchanged; search history is not recorded.
- Dashboard UI is implemented; real Clerk-session browser verification and live API data verification remain environment-dependent.
- Web authentication UI is wired to Clerk components but requires the environment keys to exercise sign-in/sign-up locally.
- Core 3 email, Google OAuth, sign-out and authenticated API flows still require a real local Clerk publishable/secret-key configuration and an available browser session.
- Google OAuth completion, refresh persistence, new-user registration and authenticated API bootstrap need end-to-end verification with a real Clerk session; the implementation now exposes failures instead of silently treating a redirect as success.
- API integration tests for Clerk token scenarios remain to be added.
- **Module 1 — migration history (2026-12-12):** the first deploy failed (P3018, `23502`) because `short_term_details` already held 2 published demo rows from `apps/api/prisma/seed.ts` on `origin/features/interactive-map`; it left 3 orphan enum types and a failed `_prisma_migrations` record that blocked all deploys. Recovered: dropped the 3 unused enum types, ran `prisma migrate resolve --rolled-back`, rewrote the migration with backfill, dry-ran it on Neon inside a rolled-back transaction, then deployed successfully. Backfill: `b1000000-…-0007` → `PARTY_HALL` + `HOUR`; `b1000000-…-0008` → `SHORT_STAY_FLAT` + `DAY`, `maximum_duration` 30 → 2 (approved). `features/interactive-map`'s `seed.ts` must set `category`, `pricingUnit` and a `maximumDuration` ≤ 2 days before it can run again.
- **Schema drift to reconcile before merge:** Neon also has `20261209000000_public_listing_coordinates` (from `origin/features/interactive-map`: nullable `listings.public_latitude/public_longitude` + index), which this branch lacks. `prisma migrate diff` (DB → this branch's schema) shows only those two columns and index. **Do not run `prisma migrate dev`, `migrate reset` or `db push` from this branch against Neon** — they would try to drop them. Merge or rebase onto that branch first. **Resolved 2026-12-12 on `maisha/search-filters-favourites`:** `features/interactive-map` was merged, and `prisma migrate diff` (Neon → branch schema) now prints an empty migration; `prisma migrate status` is up to date. `maisha/short-term-venue-listings` on its own still lacks the columns, so the same warning applies to that branch.
- **Module 1 — browser verification (2026-12-12):** Maisha verified creating, editing and archiving venues end to end in the browser with a real Clerk session. Also verified against Neon: `/health/ready` connected, `GET /api/v1/amenities` returns 18, public short-term listings return the backfilled `shortTermDetails`, `extraCharges` and numeric prices; provider routes return 401 without a token.
- Listing media upload (R2) is not implemented; the detail page displays images only if `listing_media` rows exist.
- Availability, favourites, inquiries, bookings and payments remain out of scope.

## Up Next
- Module 2: run walkthrough steps 5–9 (`docs/MAISHA_MODULE2_WALKTHROUGH.md`) with a real Clerk session, then push `maisha/search-filters-favourites` and open a PR.
- **Module 2 — Unified Search, Filters & Favourites (planning, 2026-12-12):** plan proposed, awaiting approval. Findings: the `Favorite` model and `favorites` table already exist (baseline migration), so no migration is needed for favourites; `origin/features/interactive-map` already adds a `buildPublishedWhere` filter builder (q, city, type, propertyType, min/max price, bedrooms, map bounds) and a shared `ListingCard`, and merging it into this branch conflicts in 9 files (API routes, validation, app.ts, web api.ts, listings pages, auth-status, .env.example, this tracker). Recommended: merge that branch first, then extend its filter builder. **Approved 2026-12-12** (all four points: merge first; any signed-in user may save favourites; numeric prices in the unified serializer; page route `/favourites`).
- Reconcile `maisha/short-term-venue-listings` with `features/interactive-map` (coordinate columns + seed.ts) before merging to `main`. — done on `maisha/search-filters-favourites` (2026-12-12); merge that branch rather than Module 1 alone.
- Admin listing moderation endpoints (approve/reject → `PUBLISHED`/`REJECTED` with `ModerationRecord`) — needed before any provider listing can go live without manual DB edits.
- R2 media upload for listings.
- API tests for provider listing validation, ownership (404 for other providers' listings) and status transitions.
- Configure `apps/web/.env` from the safe placeholders and run the API plus web dev servers together.
- Add listing API tests and seeded development records without touching production Neon data.
- Add isolated API tests with mocked Clerk and Prisma dependencies for missing/invalid/valid tokens, bootstrap concurrency, conflicts, inactive users, and role-escalation attempts.

## Architecture Decisions
- Clerk remains the only authentication provider; the backend maps the verified Clerk subject to the application `User`.
- (Auth module) No Prisma schema or migration change was required for authentication: the existing schema already provides unique Clerk IDs/emails, `isActive`, and unique user-role assignments.
- (Module 1) Short-term categories live in `ShortTermDetails.category`; `Listing.propertyType` is derived on the server (`RESORT`, `SHORT_STAY_FLAT` → `STAY`; all others → `VENUE`).
- (Module 1) Pricing unit (`HOUR`/`SESSION`/`DAY`) is separate from the booking duration unit (`HOUR`/`DAY`/`NIGHT`). Max booking duration is 2 days (48 hours or 2 days/nights), enforced in the API and by DB CHECK constraints.
- (Module 1) Providers may set only `DRAFT`, `PENDING_REVIEW` or `ARCHIVED`. Editing a `PUBLISHED` listing moves it back to `PENDING_REVIEW`; `ARCHIVED` is read-only; published listings cannot return to `DRAFT`.
- (Module 1) `POST /provider/listings/short-term` auto-creates a `PENDING`-verification `ProviderProfile` for the signed-in user. No `PROVIDER` role is granted. GET routes never create records.
- (Module 1) Decimal values are returned as JSON numbers, as requested for this module. This deviates from the proposed string convention in `docs/api-conventions.md` §12; clients must not do authoritative money arithmetic with them.
- (Module 1) No validation library was added (still OPEN in api-conventions); validation is hand-written in `apps/api/src/listings/validation.ts`.
- Client-supplied IDs and roles are not accepted; new users receive only `CUSTOMER`.
- (Merge, 2026-12-12) One listing serializer for every endpoint: `apps/api/src/listings/serializers.ts`. Money and coordinates are JSON numbers; public responses expose only `publicLatitude/publicLongitude`, and the exact `latitude/longitude` and `providerId` are added only in owner responses (`serializeListing(listing, true)`). `service.ts` re-exports it, so existing imports keep working.
- (Merge, 2026-12-12) The randomized public-coordinate logic moved to `apps/api/src/listings/coordinates.ts` and is used by both long-term and short-term provider flows, so short-term listings with coordinates now appear on the map. Coordinates are kept when the exact location is unchanged and regenerated when it moves.
- (Merge, 2026-12-12) Module 1's validator was renamed `short-term-validation.ts`; the teammate's long-term `validation.ts` and its tests are unchanged. `ListingServiceError` now lives only in `errors.ts` (with optional `details`).
- (Merge, 2026-12-12) Web: one `apps/web/lib/api.ts` with a single `ApiError(status, code, message, details)` and `apiRequest` helper; `priceUnit` is an alias of `priceSuffix`, so every screen uses the same price-unit rule.
- (Module 2) Any signed-in user may save favourites for now (approved 2026-12-12). `docs/roles-and-permissions.md` lists favourites as Customer-only, but no role is assigned yet; revisit when provider roles are enforced.
- (Module 1, photos) Cover photos may be given as an external https URL. This differs from the R2 media decision on `features/interactive-map` ("the server derives `fileUrl`; client-supplied file URLs are never trusted"). Accepted here because the URL is only rendered by browsers (the server never fetches it), listings are reviewed before publishing, and URL rows are kept apart by the `external/` storageKey prefix. Team to confirm.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- The API package currently has no test script or test files.
- Provider onboarding: should auto-creating a `ProviderProfile` also assign the `PROVIDER` role, and should verification status gate listing submission? (`docs/roles-and-permissions.md` §6–7 OPEN.)
- The brand palette has no error/danger colour; form errors use Warm Sand accents. Needs a design decision.
- Web uses plain CSS, not shadcn/ui as `docs/ui-context.md` specifies; shadcn/ui is not installed.
- (Merge, 2026-12-12) Provider rules now differ by listing type: long-term create/edit and all media uploads require the `PROVIDER` role and a `VERIFIED` provider profile, while short-term create/edit (Module 1) only needs a signed-in user. So short-term providers cannot upload photos until they are verified providers. Needs a team decision.
- Should external cover photo URLs stay once R2 upload is available to short-term providers, or be replaced by uploads only? (See the photos architecture decision.)
- `pnpm lint` cannot run on `maisha/short-term-venue-listings`: Next 16 removed `next lint` and this branch has no ESLint config (the Module 2 branch has it from `features/interactive-map`).

## Session Notes
- Verification run on 2026-12-08: `pnpm --filter @rent-nest/api typecheck` passed; `pnpm --filter @rent-nest/api build` passed.
- Verification run on 2026-12-08: `pnpm typecheck` passed for API and web; `pnpm build` passed for API and web. `pnpm install` completed after network permission; pnpm reported the optional Clerk shared build script as ignored.
- Core 3 verification run on 2026-12-08: official upgrade CLI completed; `pnpm typecheck` passed; `pnpm build` passed for API and web using a temporary syntactically valid publishable-key shape; no real credentials were read or committed.
- Core 3 CLI reported zero Device Trust status-handling instances and no additional source migration issues. Browser automation was unavailable, so email verification, Google sign-in, sign-in, sign-out, and a completed authenticated API request were not claimed as tested. A local API start was attempted, but the process was not reachable from the sandbox for the follow-up curl check.
- Session-flow verification on 2026-12-08: `pnpm typecheck` passed for API and web; `pnpm --filter @rent-nest/web build` passed and included `/profile`, `/sign-in`, and `/sign-up`. No real Google account or authenticated Clerk token was used, so successful Google sign-in, sign-out, refresh persistence and backend bootstrap are not claimed as completed tests.
- Web routes verified by build: `/`, `/listings`, `/listings/[id]`, `/sign-in`, and `/sign-up`.
- Clerk fix verification run on 2026-12-08: web typecheck passed; web production build passed with a syntactically valid temporary publishable-key shape; local dev logs showed the sign-up route compiled without the previous `useSession`/provider error. No real key was read or committed. The workspace does not contain `apps/web/.env`, so a real authenticated sign-up click remains environment-dependent.
- Dashboard verification run on 2026-12-08: `pnpm --filter @rent-nest/web typecheck` passed and `pnpm --filter @rent-nest/web build` passed; the build included `/dashboard`. No real Clerk browser session or live API/database data was used, so end-to-end sign-in redirect and populated dashboard rendering remain unclaimed.
- No relevant tests were available to run. Health endpoint runtime checks were not run because no API server/database test environment was started.
- Existing Neon data, Clerk settings, Prisma schema, migrations, Docker configuration and health handlers were not changed.
- Module 1 verification on 2026-12-11: `pnpm install` completed; `prisma validate` passed; `prisma generate` passed; `pnpm typecheck` passed (api + web); `pnpm build` passed (api + web, all 3 new provider routes compiled). Scripted validator checks passed for capacity, 48h/2-day max, session length, min ≤ max, money format, status restrictions, unknown fields and duplicate charges. Local API smoke test (offline DB): `/health` 200, provider routes 401 without/with invalid token, bad listing ID 404, malformed JSON 400 JSON, DB-down 503 JSON. Built web app served `/listings/[id]` (API offline → "temporarily unavailable") and all `/provider/venues*` pages with HTTP 200. No migration was run and no Neon data was read or changed.
- Module 1 migration on 2026-12-12: first `prisma migrate deploy` FAILED (see In Progress); recovery via `prisma db execute` (DROP TYPE ×3) and `prisma migrate resolve --rolled-back`; rewritten migration dry-run on Neon in a rolled-back transaction succeeded; second `prisma migrate deploy` succeeded; `prisma migrate status` reports up to date; drift check shows only `features/interactive-map`'s coordinate columns. Local API against Neon: public GETs and 401 checks passed as listed above.
- Tooling note: `pnpm` is only available via `corepack pnpm` on this machine; `turbo` needs a `pnpm` binary on PATH (run `corepack enable` once, or prefix commands with `corepack`).
- Module 2 Step 1 on 2026-12-12: merged `origin/features/interactive-map` (`79c1f10`) into `maisha/search-filters-favourites`. 9 conflicts resolved (`.env.example`, `app.ts`, `listings/routes.ts`, `listings/validation.ts`, `auth-status.tsx`, `listings/page.tsx`, `listings/[id]/page.tsx`, `lib/api.ts`, this tracker). Both trackers were kept in full. Their route-test fixture gained `extraCharges: []`, and the owner-coordinate assertions now expect numbers. The seed's demo short-term rows now set `category`/`pricingUnit`, and the stay's `maximumDuration` is 2, matching the migration backfill. The mobile `Listing.price` type is now `number`. Checks: `pnpm install` OK; `prisma validate` and `generate` OK; `pnpm typecheck` passed for API, web and mobile; `pnpm --filter @rent-nest/api test` passed 44/44; `pnpm lint` 0 errors (the same 6 `<img>` warnings as before); seed script type-checks; `pnpm build` passed for API and web. `prisma migrate status` is up to date, and `migrate diff` against Neon is empty. Not run: browser or live API checks of the merged state, and the seed itself (nothing was written to Neon).
- Module 2 Steps 2–6 on 2026-12-12: `pnpm typecheck` passed (API, web, mobile); `pnpm --filter @rent-nest/api test` passed 70/70 (44 existing + 15 search unit + 4 search route + 7 favourites); `pnpm lint` 0 errors (same 6 `<img>` warnings); `pnpm build` passed (API + web, includes `/favourites`). Live read-only checks with the built API against Neon: default search 8 results/`total` 8; `limit=2&page=2` → page 2 of 4; `sort=price_desc` 45000 first; `category=PARTY_HALL&minCapacity=50` → 1, `minCapacity=100` → 0; `q=banani` → 1; `type=LONG_TERM&bedrooms=3&maxPrice=40000` → 1; invalid filters → 400 with details; bounds + `limit=50` OK; no exact coordinates in public results; favourites routes 401 without a token. The local dev servers (already running) rendered `/listings` with filters ("1 space found", drawer badge 2, heart buttons), the invalid-filter message, `/favourites`, `/dashboard` and the detail page heart (all 200). No data was written to Neon.
- Module 2 fix on 2026-12-12: in the `/listings` "More filters" drawer, the Price (BDT) column overflowed into the Size column. The cause was browser defaults: fieldsets have `min-inline-size: min-content`, and number inputs have an intrinsic width. Fixed in `apps/web/app/listings/listings.css`: fieldsets, labels and inputs get `min-width: 0`, inputs are `width: 100%`, the price row uses `minmax(0, 1fr)` columns and the grid uses `minmax(min(100%, 220px), 1fr)`. `pnpm --filter @rent-nest/web typecheck` and `build` passed. Not checked visually in a browser by Claude.
- Module 2 fix on 2026-12-12 (heart shown as "Saved" when signed out, found in browser testing): `FavouritesProvider` kept the last loaded favourites list without recording whose it was, so after a session change a previous user's list could still mark hearts as saved (until the next fetch finished, or indefinitely if it failed). It also treated clicks before Clerk loaded as signed-out. Fix: the list is now tagged with the Clerk `userId` that loaded it, and `isSaved` is true only when that matches the current signed-in user and the list is `ready`. `FavouriteButton` shows "Save" whenever signed out, stays disabled until Clerk has loaded, and when signed out redirects to `/sign-in?redirect_url=<current page>`. Note: the detail page's "Sign in to enquire" button for long-term listings is static (shown even when signed in), so it does not indicate sign-in state. Checks: web typecheck passed, lint 0 errors, web build passed. The signed-out server render of `/listings/[id]` shows `class="favourite-button labelled"`, `aria-pressed="false"` and the text "Save". Signed-in transitions were not re-tested in a browser by Claude.
- Module 1 photos verification on 2026-12-13: `pnpm --filter @rent-nest/api test` 11/11 passed; `pnpm typecheck` passed (api + web; the first run failed only on stale `.next/types` left by a Module 2 build and passed after `pnpm build` regenerated them); `pnpm build` passed (api + web). Read-only Neon check: all 8 seeded listings exist with 0 media and no `seed/`/`external/` rows, so the seed would insert exactly 8 rows. **The seed has NOT been run yet:** there is no local database, `apps/api/.env` points at the shared Neon database, so it waits for explicit approval. Photo rendering has not been checked in a browser yet.
- Module 2 photos merge on 2026-12-13: merged `maisha/short-term-venue-listings` (`3903d69`, listing photos) into `maisha/search-filters-favourites`. Conflicts: `seed.ts` (teammate seed kept, `seedListingMedia` added at the end), `validation.ts` (teammate file kept; cover parsing applied to `short-term-validation.ts`), `serializers.ts` (primary-first media order), duplicate `coverImageUrl` in `lib/api.ts`, `/listings`, `/dashboard`, `/listings/[id]` (Module 2 versions kept; covers come from `ListingCard` → `ListingCover` and `ListingGallery`, so Module 1's `ListingPhoto` was removed here) and this tracker (all lines kept). Checks: API tests 81/81, `pnpm typecheck` passed (API, web, mobile), `pnpm lint` 0 errors (same 6 `<img>` warnings), `pnpm build` passed. Seed not run (shared Neon, awaiting approval); photos not yet checked in a browser.
- Photo seed RUN on 2026-12-13 (approved by Maisha): only the photo step (`seedListingMedia`) was run against the shared Neon database; result `seeded 8, skipped 0`. A read-only check confirmed each seeded listing `b1000000-…-0001`…`0008` now has exactly 1 media row, marked primary. The full demo seed was not run, so no listing data changed. Undo, if ever needed: delete `listing_media` rows whose `storage_key` starts with `seed/`.
- Photos not showing on `/listings` (reported 2026-12-13): the API already returned `media` with the seeded `fileUrl`s, and the rendered HTML had the `<img>` tags. Cause: the web server fetched listings with `next: { revalidate: 30 }`, and Next.js keeps that cache on disk (`apps/web/.next/cache`) across restarts, so the first load after a restart showed the pre-seed data. Fix: public listing reads in `apps/web/lib/api.ts` now use `cache: "no-store"`. Checks: API tests 11/11, `pnpm typecheck` and `pnpm build` passed.
- On `maisha/search-filters-favourites` the same fix covers all three public reads in `apps/web/lib/api.ts`: `getListings`, `searchListings` (used by `/listings`) and `getListing` (detail page). `/dashboard` and `/favourites` fetch in the browser and were not affected.
- **Scope change on 2026-12-13 (Maisha's request):** photo seeding and the cover photo URL are Module 1 (short-term) only; long-term rental listings belong to Labiba's long-term listings module. On the shared Neon database the 6 `seed/` photo rows on long-term listings `b1000000-…-0001`…`0006` were deleted (one transaction, exactly 6 rows; Labiba's 3 uploaded `listings/…` media rows were not touched). Remaining `seed/` rows: `…-0007` and `…-0008` only. `seed-media.ts` now lists only those two and skips any non-`SHORT_TERM` listing. The cover photo URL is accepted only by the short-term create route and the short-term edit route (which returns 409 for other listing types), and the field exists only in the venue form. Card rendering stays generic: any listing with `media` shows its cover; long-term listings without media keep the gradient.

## Git Progress
- Auth, web foundation and dashboard work is committed (`c4f6e2b`, `b771e7c`).
- Module 1 is committed on `maisha/short-term-venue-listings` (`18cf674 feat: add short-term venue and stay listings`) and pushed to `origin` (2026-12-12); not merged to `main`.
- Module 2 branch `maisha/search-filters-favourites` created from `18cf674` (2026-12-12); no Module 2 code yet.
- `maisha/search-filters-favourites`: tracker note commit, then a merge commit of `origin/features/interactive-map` (2026-12-12); not pushed.
- `maisha/search-filters-favourites`: Module 2 Steps 2–6 committed on top of the merge commit `1746031` (`feat: add unified search, filters and favourites`) and pushed to `origin` with the branch (2026-12-12); not merged to `main`.
- Update: `18cf674` was pushed to `origin/maisha/short-term-venue-listings`. Listing photo support is committed on top of it on the same branch and merged into `maisha/search-filters-favourites`; nothing is merged into `main`.

## Feature Finalization
- Module 2 (search, filters, favourites): code complete with API tests; NOT finalized — pending signed-in browser verification (walkthrough steps 5–9) and review.
- Authentication: backend implementation is complete for its scope; finalization remains pending API test coverage and review.
- Module 1: code complete, migration applied and browser-verified (create/edit/archive), but NOT finalized — pending reconciliation with `features/interactive-map`, API tests and review. (Reconciliation done on `maisha/search-filters-favourites`, 2026-12-12.)

## Team Progress merged from `features/interactive-map` (2026-12-12)

> Kept verbatim from that branch's tracker when it was merged into `maisha/search-filters-favourites` (headings demoted one level). It describes that branch's state as of 2026-12-10.

Long-term listings (feature 06) and photo/video upload (feature 07) are implemented. A cross-app bug-fix and hardening pass was merged on top on 2026-12-10.

### Current Goal
Live end-to-end verification (real R2 bucket, database and Clerk sessions), then the nearby-facility map layer and the next marketplace features.

### Feature status
| Feature | Status |
|---|---|
| Clerk auth (API, web, mobile) | Implemented; real-session flows not exercised end-to-end |
| Public listing discovery (web, mobile) | Implemented |
| Interactive web map (spec 05) | Implemented except the nearby-facility layer UI |
| Long-term listings, provider CRUD (spec 06) | Complete against its Definition of Done (mocked tests) |
| Photo & video upload via R2 (spec 07) | Implemented; not verified against a real R2 bucket, database or Clerk session |
| Availability, bookings, payments, reviews, notifications, moderation, AI | Not started |

### Completed

#### Backend (`apps/api`)
- Express 5 API with Helmet, CORS allow-list, JSON limit, Clerk `clerkMiddleware()`, public `/health` and `/health/ready`.
- Clerk auth: protected `POST /api/v1/auth/bootstrap` and `GET /api/v1/auth/me`. New users get `CUSTOMER` only; inactive users are rejected, duplicate emails return 409, and concurrent bootstraps recover. Bootstrap requires a **verified** email (the unverified-primary fallback was removed on 2026-12-10).
- Listings module (`src/listings/`: `routes.ts`, `service.ts`, `validation.ts`, `r2-storage.ts`):
  - Public `GET /api/v1/listings` with filters `q` (title/description/area/city), `type`, `propertyType` (one value or a comma list such as `VENUE,HALL`), `city`, `minPrice`/`maxPrice`, `bedrooms` and validated map bounds (north > south, east > west).
  - Public `GET /api/v1/listings/:id`: malformed IDs return 404 without a database query.
  - Provider CRUD: `GET /me`, `POST /`, `PATCH /:id` require an active, verified provider. Creation is DRAFT-only, and only DRAFT/REJECTED listings can be edited. The server generates randomized public coordinates; exact coordinates go only to the owner.
  - Media: `POST /:id/media/presign`, `POST /:id/media`, `PATCH /:id/media/reorder` and `DELETE /:id/media/:mediaId`.
    - Limits: 15 items, 2 videos, 10 MB per image, 50 MB per video.
    - Confirm checks the object in R2, then writes in a transaction that row-locks the listing.
    - Exactly one image cover is kept, and `storageKey` is never returned to clients.
    - Without `R2_*` variables, media endpoints return 503 `MEDIA_STORAGE_NOT_CONFIGURED`.
- Location services (`src/locations/`): `GET /api/v1/locations/search` (Nominatim) and `GET /api/v1/map/facilities` (Overpass, 7 categories, each result labelled with its real category). Both are per-IP rate-limited (30 and 20 requests/min) and use size-capped TTL caches. Outbound Nominatim calls are spaced to ≤1 request/s.
- Prisma schema with 27 models, 3 migrations and a demo seed (`pnpm --filter @rent-nest/api db:seed`).
- Tests: `pnpm --filter @rent-nest/api test` runs Node's test runner over the listings validation, routes and media tests (mocked Prisma, Clerk and R2).
- Dockerfile and `docker-compose.yml` for the API.

#### Web (`apps/web`)
- Clerk Core 3. Pages: landing, `/listings`, `/listings/[id]` (with photo/video gallery), `/dashboard`, `/dashboard/listings` (provider create/edit form plus `MediaManager` uploads with progress, cover, reorder and delete), `/map`, `/profile`, `/sign-in`, `/sign-up`.
- Shared `ListingCard` with cover image (`ListingCover`) and correct price units (`/ month` for long-term; `/ night`, `/ day` or `/ hour` for short-term).
- Dashboard categories: Homes → `LONG_TERM`, Stays → `SHORT_TERM`, Venues → `propertyType=VENUE,HALL`. Activities, Sports and Games are shown disabled as "Coming soon".
- `/map`: list/map toggle, cover thumbnails and popups, marker↔card selection, "Search this area". Location search is debounced and abortable. Choosing a result or granting geolocation moves the map and searches that area.
- ESLint 9 flat config (`eslint-config-next`); `pnpm lint` passes with 0 errors.

#### Mobile (`apps/mobile`, package `@rent-nest/mobile`)
- Clerk Expo auth (email/password, email-code sign-up, Google SSO, secure token cache, protected route groups).
- Explore tab with API search, category filters (same mapping as web) and loading/empty/error/refresh states. Saved, Bookings, Inbox and Profile tabs are placeholders.
- Fixed on 2026-12-10: listing images (`media[].fileUrl`), category filters, Clerk error display, and non-JSON responses. Removed Expo starter files and added a `typecheck` script.

### In Progress / Remaining
- **Live verification of feature 07:** needs a real R2 bucket whose CORS policy allows `PUT` with `Content-Type` from the web origin, plus a database and a Clerk provider session.
- **Feature 07 follow-ups:**
  - Orphaned R2 objects (presigned but never confirmed, or failed deletes) have no cleanup job.
  - Public images use plain `<img>` (6 lint warnings); there is no `next/image` remote pattern for the R2 domain.
- The nearby-facility layer UI (spec 05) is not built; the API endpoint exists.
- Public-coordinate backfill for older listings is pending. Marker clustering is not built.
- No tests for web or mobile, and no API tests for the auth or location endpoints yet.
- `packages/types`, `packages/api-client` and `packages/validation` are empty, so the web and mobile `Listing` types are duplicated.
- Web pages are protected client-side only; the API enforces auth.
- Mobile and API have no lint setup.
- Real Clerk flows (Google OAuth, email verification, sign-out, mobile on a device) have not been exercised end-to-end.

### Up Next
1. Live R2 + database + Clerk verification of provider listing and media flows.
2. API tests for auth bootstrap and location endpoints.
3. Shared contracts in `packages/types`.
4. Nearby-facility map layer.

### Architecture Decisions
- Clerk is the only authentication provider; the backend maps the verified Clerk subject to the application `User`.
- Client-supplied IDs, roles and file URLs are never trusted. New users receive only `CUSTOMER`, and the server derives media `fileUrl`.
- Only public (approximate) coordinates leave the API for non-owners.
- Uploads go directly from the browser to R2 via presigned `PUT`; the API confirms and records them.
- Discovery categories without data-model support are shown disabled as "Coming soon" (decided 2026-12-10).
- Rate limiting and caching are in-process (single API instance). Set `TRUST_PROXY` behind a proxy.
- ESLint is pinned to v9 because the Next ESLint plugins do not support v10 yet.

### Open Questions
- `docs/features/authentication-and-login.md` is referenced by a feature spec but does not exist.
- `docs/feature-spec/06-shport.md` is an empty, untracked local file (the real spec is `06-longtermlisting.md`). Delete it?

### Session Notes
- **2026-12-10, merge of the bug-fix pass with features 06/07.**
  - My fixes were rebased onto the teammate's feature commits. Conflicts were resolved so both sets of work are kept: the listing fixes moved into `service.ts`, and the cards, map and detail page keep the cover images and gallery.
  - Fixed 3 lint errors in the new feature code: `set-state-in-effect` twice in `/dashboard/listings`, plus an `<a>` used instead of `Link`, and `Math.random` during render in `media-manager.tsx`.
  - Results: `pnpm typecheck` passed (API, web, mobile); `pnpm lint` reported 0 errors and 6 `<img>` warnings; `pnpm --filter @rent-nest/api test` passed 44/44 (41 existing plus 3 new: malformed-ID 404, comma `propertyType`, invalid filter/bounds); `pnpm build` passed (API, web).
  - Not run: live database, R2, Nominatim/Overpass, browser/device, or real Clerk sessions.
- 2026-12-10 (earlier): bug-fix pass. A smoke test against a dummy database confirmed the validation and rate-limit responses.
- 2026-12-10 (teammate): features 06 and 07. API tests 41/41, typecheck and builds passed.
- 2026-12-09: interactive map. 2026-12-08: Clerk Core 3 upgrade, web foundation and dashboard.

### Git Progress
- Branch `features/interactive-map`: the teammate's feature 06/07 commits, followed by the bug-fix commit, pushed to GitHub on 2026-12-10.
