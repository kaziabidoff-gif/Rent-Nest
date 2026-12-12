# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
Module 1 — Short-Term Venue & Stay Listings (branch `maisha/short-term-venue-listings`)

## Current Goal
Let providers create, edit, submit for review and archive short-term venue/stay listings, and show full short-term details on the public listing page. Booking, payments, availability slots and admin approval are explicitly out of scope.

## Completed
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
- Dashboard UI is implemented; real Clerk-session browser verification and live API data verification remain environment-dependent.
- Web authentication UI is wired to Clerk components but requires the environment keys to exercise sign-in/sign-up locally.
- Core 3 email, Google OAuth, sign-out and authenticated API flows still require a real local Clerk publishable/secret-key configuration and an available browser session.
- Google OAuth completion, refresh persistence, new-user registration and authenticated API bootstrap need end-to-end verification with a real Clerk session; the implementation now exposes failures instead of silently treating a redirect as success.
- API integration tests for Clerk token scenarios remain to be added.
- **Module 1 — migration history (2026-12-12):** the first deploy failed (P3018, `23502`) because `short_term_details` already held 2 published demo rows from `apps/api/prisma/seed.ts` on `origin/features/interactive-map`; it left 3 orphan enum types and a failed `_prisma_migrations` record that blocked all deploys. Recovered: dropped the 3 unused enum types, ran `prisma migrate resolve --rolled-back`, rewrote the migration with backfill, dry-ran it on Neon inside a rolled-back transaction, then deployed successfully. Backfill: `b1000000-…-0007` → `PARTY_HALL` + `HOUR`; `b1000000-…-0008` → `SHORT_STAY_FLAT` + `DAY`, `maximum_duration` 30 → 2 (approved). `features/interactive-map`'s `seed.ts` must set `category`, `pricingUnit` and a `maximumDuration` ≤ 2 days before it can run again.
- **Schema drift to reconcile before merge:** Neon also has `20261209000000_public_listing_coordinates` (from `origin/features/interactive-map`: nullable `listings.public_latitude/public_longitude` + index), which this branch lacks. `prisma migrate diff` (DB → this branch's schema) shows only those two columns and index. **Do not run `prisma migrate dev`, `migrate reset` or `db push` from this branch against Neon** — they would try to drop them. Merge or rebase onto that branch first.
- **Module 1 — browser verification (2026-12-12):** Maisha verified creating, editing and archiving venues end to end in the browser with a real Clerk session. Also verified against Neon: `/health/ready` connected, `GET /api/v1/amenities` returns 18, public short-term listings return the backfilled `shortTermDetails`, `extraCharges` and numeric prices; provider routes return 401 without a token.
- Listing media upload (R2) is not implemented; the detail page displays images only if `listing_media` rows exist.
- Availability, favourites, inquiries, bookings and payments remain out of scope.

## Up Next
- Reconcile `maisha/short-term-venue-listings` with `features/interactive-map` (coordinate columns + seed.ts) before merging to `main`.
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
- (Module 1, photos) Cover photos may be given as an external https URL. This differs from the R2 media decision on `features/interactive-map` ("the server derives `fileUrl`; client-supplied file URLs are never trusted"). Accepted here because the URL is only rendered by browsers (the server never fetches it), listings are reviewed before publishing, and URL rows are kept apart by the `external/` storageKey prefix. Team to confirm.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- The API package currently has no test script or test files.
- Provider onboarding: should auto-creating a `ProviderProfile` also assign the `PROVIDER` role, and should verification status gate listing submission? (`docs/roles-and-permissions.md` §6–7 OPEN.)
- The brand palette has no error/danger colour; form errors use Warm Sand accents. Needs a design decision.
- Web uses plain CSS, not shadcn/ui as `docs/ui-context.md` specifies; shadcn/ui is not installed.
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
- Module 1 photos verification on 2026-12-13: `pnpm --filter @rent-nest/api test` 11/11 passed; `pnpm typecheck` passed (api + web; the first run failed only on stale `.next/types` left by a Module 2 build and passed after `pnpm build` regenerated them); `pnpm build` passed (api + web). Read-only Neon check: all 8 seeded listings exist with 0 media and no `seed/`/`external/` rows, so the seed would insert exactly 8 rows. **The seed has NOT been run yet:** there is no local database, `apps/api/.env` points at the shared Neon database, so it waits for explicit approval. Photo rendering has not been checked in a browser yet.
- Photo seed RUN on 2026-12-13 (approved by Maisha): only the photo step (`seedListingMedia`) was run against the shared Neon database; result `seeded 8, skipped 0`. A read-only check confirmed each seeded listing `b1000000-…-0001`…`0008` now has exactly 1 media row, marked primary. The full demo seed was not run, so no listing data changed. Undo, if ever needed: delete `listing_media` rows whose `storage_key` starts with `seed/`.
- Photos not showing on `/listings` (reported 2026-12-13): the API already returned `media` with the seeded `fileUrl`s, and the rendered HTML had the `<img>` tags. Cause: the web server fetched listings with `next: { revalidate: 30 }`, and Next.js keeps that cache on disk (`apps/web/.next/cache`) across restarts, so the first load after a restart showed the pre-seed data. Fix: public listing reads in `apps/web/lib/api.ts` now use `cache: "no-store"`. Checks: API tests 11/11, `pnpm typecheck` and `pnpm build` passed.
- **Scope change on 2026-12-13 (Maisha's request):** photo seeding and the cover photo URL are Module 1 (short-term) only; long-term rental listings belong to Labiba's long-term listings module. On the shared Neon database the 6 `seed/` photo rows on long-term listings `b1000000-…-0001`…`0006` were deleted (one transaction, exactly 6 rows; Labiba's 3 uploaded `listings/…` media rows were not touched). Remaining `seed/` rows: `…-0007` and `…-0008` only. `seed-media.ts` now lists only those two and skips any non-`SHORT_TERM` listing. The cover photo URL is accepted only by the short-term create route and the short-term edit route (which returns 409 for other listing types), and the field exists only in the venue form. Card rendering stays generic: any listing with `media` shows its cover; long-term listings without media keep the gradient.

## Git Progress
- Auth, web foundation and dashboard work is committed (`c4f6e2b`, `b771e7c`).
- Module 1 is committed on `maisha/short-term-venue-listings` (`feat: add short-term venue and stay listings`); not pushed or merged.
- Update: `18cf674` was pushed to `origin/maisha/short-term-venue-listings`. Listing photo support is committed on top of it on the same branch and merged into `maisha/search-filters-favourites`; nothing is merged into `main`.

## Feature Finalization
- Authentication: backend implementation is complete for its scope; finalization remains pending API test coverage and review.
- Module 1: code complete, migration applied and browser-verified (create/edit/archive), but NOT finalized — pending reconciliation with `features/interactive-map`, API tests and review.
