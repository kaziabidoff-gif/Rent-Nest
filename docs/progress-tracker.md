# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
Feature 07 — Property Photo & Video Upload System (Cloudflare R2)

## Current Goal
Let verified providers upload, order, set a cover for, and delete listing photos/videos via R2 presigned uploads, and show them on public cards, map popups and the listing detail page.

## Feature 7 — Property Photo & Video Upload System
**Status:** Implemented; automated checks pass. Not yet verified against a real R2 bucket, database or Clerk session, so DoD item 4 (end-to-end upload flow) remains unverified.
**Verification (2026-12-10):** `pnpm --filter @rent-nest/api test` 41/41 passed (26 new media tests); `pnpm --filter @rent-nest/api build`, `pnpm typecheck` (API + web) and `pnpm --filter @rent-nest/web build` passed.

## Feature 1 — Long-Term Listings
**Status:** Complete against `docs/feature-spec/06-longtermlisting.md`'s Definition of Done.
**Verification:** 15/15 API tests passed; API build, workspace typecheck, and web production build passed. No live Clerk session or database-backed CRUD was exercised.

## Completed
- **Feature 07 API:** added `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`; new `apps/api/src/listings/r2-storage.ts` (lazy R2 S3 client, signed `PUT` with Content-Type/Content-Length, `HeadObject`, delete, MIME/size validator, file-name sanitizer). The API starts and tests run without R2 env vars; media endpoints then return `503 MEDIA_STORAGE_NOT_CONFIGURED`.
- **Feature 07 endpoints:** `POST /api/v1/listings/:id/media/presign`, `POST /:id/media` (201), `PATCH /:id/media/reorder` and `DELETE /:id/media/:mediaId` (both return `{ media: [...] }`). All require a verified owning provider (`403 FORBIDDEN`), an existing listing (`404 LISTING_NOT_FOUND`), and DRAFT/REJECTED status (`409 LISTING_NOT_EDITABLE`). Limits: 15 items (`409 MEDIA_LIMIT_REACHED`), 2 videos (`409 VIDEO_LIMIT_REACHED`), images 10 MB, videos 50 MB.
- **Feature 07 integrity:** confirm validates the listing-scoped key, derives `fileUrl` on the server (client value must match), verifies the object exists in R2 with an allowed type/size (deletes mismatches), and writes in a transaction holding a `SELECT … FOR UPDATE` row lock on the listing. Only images can be cover; exactly one cover is kept; delete renormalizes `displayOrder` and promotes the lowest-order image. Media rows are deleted before the R2 object; a failed object delete is logged, not surfaced. `storageKey` is never serialized.
- **Feature 07 private-bucket support (2026-12-12):** `r2-storage.ts` reads optional `S3_ENDPOINT` (falls back to the R2 endpoint from `R2_ACCOUNT_ID`) and `S3_REGION` (default `"auto"`); `R2_ACCOUNT_ID` and `R2_PUBLIC_BASE_URL` are no longer required. New `createPresignedDownloadUrl(storageKey, expiresInSeconds = 3600)` (`GetObjectCommand`). `publicUrlFor` returns `null` when `R2_PUBLIC_BASE_URL` is empty. In that case, presign returns a signed preview URL, confirm ignores the client `fileUrl` and stores `null`, and every media response (listing reads, confirm, reorder, delete) gets a fresh signed GET URL. The S3 client now uses `requestChecksumCalculation: "WHEN_REQUIRED"` so presigned browser PUTs carry no SDK checksum. 3 new tests (44 total). Follow-up after a browser `PUT` 403 from Tigris: a custom `S3_ENDPOINT` now sets `forcePathStyle: true` (`https://t3.storage.dev/<bucket>/<key>`), and the presigned `PUT` no longer includes `ContentLength`, so only `host` is signed. Type and size are enforced only by the confirm-time `HeadObject` check, which deletes objects that break the limits. Live check on 2026-12-12: new `pnpm --filter @rent-nest/api storage:verify` (`apps/api/scripts/verify-storage-upload.ts`) presigns a `PUT` with the API's own storage code and `.env` credentials. It uploads to Tigris and gets **200**, then HEAD, signed GET (bytes match) and delete all succeed. 200 was also returned with browser-like `Origin`/`Referer` headers and for an 8 MB body. The browser `PUT` 403 the user reported could not be reproduced. `uploadFileToStorage` now shows the store's XML error `Code`/`Message`, so the next browser failure names its cause.
- **Feature 07 web:** `lib/api.ts` media types/helpers plus an XHR upload with progress; new `components/listings/media-manager.tsx` (drag-and-drop, multi-select, client-side type/size/quota checks, per-file presign → upload → confirm progress, cover, ←/→ reorder, delete, clear R2-not-configured message). `/dashboard/listings` opens the new draft in edit mode and scrolls to **Photos & Videos** after creation; editing a draft/rejected listing shows its media.
- **Feature 07 public UI:** `components/listings/listing-cover.tsx` shows the cover on `/`, `/listings` and `/dashboard` cards; `/map` list cards and popups show the cover; `components/listings/listing-gallery.tsx` adds a photo/video gallery (`<video controls playsInline>`) to `/listings/[id]`. Listings without photos keep the existing gradient fallback.
- Added the Expo mobile Clerk foundation with secure token caching, protected auth/app route groups, Google browser SSO, email/password sign-in, email verification sign-up, sign-out, and session-aware redirects.
- Added mobile API services and typed application-user/listing contracts using authenticated Bearer requests to the existing Express endpoints.
- Replaced the starter mobile Explore screen with backend-backed search, typed category filters for supported listing types, reusable listing cards, loading/empty/error/refresh states, and authenticated customer greeting.
- Added authenticated Saved, Bookings, Inbox and Profile tabs with honest empty states and profile sign-out.
- Added `apps/mobile/.env.example` and the `rentnest` deep-link scheme; no Clerk secrets or database credentials are included.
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
- Added the web `/map` route with Leaflet markers, responsive Map/List switching, marker/card selection, location search UI, and explicit “Search this area” behaviour.
- Added additive nullable public listing coordinates and a reviewed migration; public listing serialization no longer exposes private latitude/longitude fields.
- Extended listing search with validated visible-map bounds and added backend Nominatim and Overpass endpoints with in-memory TTL caching and bounded facility responses.
- Implemented long-term listing validation and protected provider CRUD at `GET /api/v1/listings/me`, `POST /api/v1/listings`, and `PATCH /api/v1/listings/:id`; provider access checks the mapped active user, PROVIDER role and verified profile.
- Added `apps/api/src/listings/service.ts` for transaction-backed listing/detail writes, DRAFT-only creation, DRAFT/REJECTED edit rules, server-generated randomized public coordinates that stay stable when an unchanged location is edited, owner-only exact coordinate serialization, and validated public search filters including map bounds. Edits remove any inconsistent short-term subtype atomically.
- Added the responsive `/dashboard/listings` provider workspace with create/edit form, owned listing statuses, Clerk Bearer API helpers, and API field-level validation display.
- Added validation and mocked HTTP route tests for public list/detail coordinate privacy, map-bound filtering/rejection, provider owner coordinates/authorization, forced DRAFT/BDT/LONG_TERM defaults, and PATCH ownership/editability/subtype integrity; the API test script runs them through Node's test runner. No Prisma schema, migration or mobile files changed.

## In Progress
- Feature 07 live verification: needs a real R2 bucket (`R2_*` vars in `apps/api/.env`) whose CORS policy allows `PUT` with `Content-Type` from the web origin, plus a local database and Clerk provider session, to exercise presign → upload → confirm → reorder/cover → delete and public rendering.
- Tigris browser upload still reported 403 in the browser, but it is not reproducible server-side (see Completed). Retry in the browser and read the error code it now shows. Earlier note: needs bucket CORS allowing `PUT` + `Content-Type` from the web origin. Signed GET URLs expire after 1 hour, so a page left open longer shows broken media until it reloads.
- Feature 07 follow-ups: orphaned R2 objects (presigned but never confirmed, or failed deletes) have no cleanup job; public images use plain `<img>` (no `next/image` remote pattern configured for the R2 domain).
- Public-coordinate backfill and provider pin/address entry are still pending; existing listings remain listable but unmappable until public coordinates are populated.
- Facility category attribution/normalization, marker clustering, rate-limit middleware, and full UI/API test coverage remain follow-up work.
- Diagnosed and partially fixed Expo SDK 58 install/static-rendering issues: Expo-compatible versions are now `expo-auth-session@~58.0.20` and `expo-secure-store@~58.0.3`; pnpm build approvals explicitly set `browser-tabs-lock: false` and `core-js: false` because their scripts are nonessential for this app (`browser-tabs-lock` only prints a postinstall message and `core-js` has an optional polyfill postinstall).
- Fixed mobile static-rendering import resolution by changing new `src/` imports to the existing `@/* -> ./*` TypeScript alias form (`@/src/...`).
- Initial web export reached Metro and exposed the alias issue; the follow-up verification was blocked after `pnpm install` attempted unavailable registry downloads and left local node_modules incomplete.
- Mobile dependency installation and runtime verification are blocked until npm registry DNS/network access is available; `@clerk/expo` and Expo secure-storage/auth-session packages are declared but not installed locally.
- Mobile TypeScript/lint, Expo startup, real Google/email auth, session persistence, and live listing rendering remain unverified for the same dependency/environment reason.
- Dashboard UI is implemented; real Clerk-session browser verification and live API data verification remain environment-dependent.
- Web authentication UI is wired to Clerk components but requires the environment keys to exercise sign-in/sign-up locally.
- Core 3 email, Google OAuth, sign-out and authenticated API flows still require a real local Clerk publishable/secret-key configuration and an available browser session.
- Google OAuth completion, refresh persistence, new-user registration and authenticated API bootstrap need end-to-end verification with a real Clerk session; the implementation now exposes failures instead of silently treating a redirect as success.
- API integration tests for Clerk token scenarios remain to be added.
- Listing CRUD media uploads, availability, favourites, inquiries, bookings and payments remain out of this long-term listing implementation scope.
- Live database-backed authorization, persistence, and real Clerk-session checks remain environment-dependent; mocked API route tests cover the long-term listing contract.

## Up Next
- Configure `apps/web/.env` from the safe placeholders and run the API plus web dev servers together.
- Add seeded development records and verify provider CRUD with a local Clerk session and development database without touching production Neon data.
- Add isolated API tests with mocked Clerk and Prisma dependencies for missing/invalid/valid tokens, bootstrap concurrency, conflicts, inactive users, and role-escalation attempts.

## Architecture Decisions
- Clerk remains the only authentication provider; the backend maps the verified Clerk subject to the application `User`.
- No Prisma schema or migration change was required: the existing schema already provides unique Clerk IDs/emails, `isActive`, and unique user-role assignments.
- Client-supplied IDs and roles are not accepted; new users receive only `CUSTOMER`.

## Open Questions
- Feature 07 spec does not define the reorder/delete response envelope; implemented as `data: { media: [...] }`.
- Feature 07 confirm additionally checks the uploaded object in R2 (`HeadObject`) beyond the spec's listed validations, so a client cannot attach a missing file or misdeclare an image/video to bypass the video limit.
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- The feature spec's example property types differ from Prisma's installed enum; validation and UI follow the schema's `HOUSE`, `APARTMENT`, `ROOM`, `OFFICE`, `HALL`, `VENUE`, `STAY`, `OTHER` values.

## Session Notes
- Feature 07 session on 2026-12-10: no Prisma schema, migration or `apps/mobile` changes. The spec file is `docs/feature-spec/07-Property_Photo_&_Video_Upload_System.md`. `pnpm add` reported `crypto-js@4.2.0` deprecated; it comes from the existing mobile `@clerk/expo` dependency, not the new AWS SDK packages. No live R2, database, browser or Clerk-session test was run.
- Long-term listing verification on 2026-12-09: API unit and mocked route tests passed (15/15); workspace `pnpm typecheck`, API build and web production build passed, with `/dashboard/listings` included. Tests verify public list/detail omit exact coordinate fields, list bounds filter `publicLatitude`/`publicLongitude`, provider authorization/edit rules, stable public coordinates on unchanged edits, and subtype integrity. No live Clerk session or database-backed provider CRUD was exercised.
- The API schema's installed `PropertyType` enum is `HOUSE`, `APARTMENT`, `ROOM`, `OFFICE`, `HALL`, `VENUE`, `STAY`, `OTHER`; validation and UI follow that enum because the feature spec's example values do not match Prisma.
- The web `.env.example` contained credential-like values during this session; restored safe Clerk placeholders and the local API URL example.
- Interactive-map verification on 2026-12-09: Prisma client generation, API typecheck, web typecheck, and web production build passed after isolating Leaflet behind a client-only dynamic import. No live database, Nominatim, Overpass, or browser interaction test was run.
- Verification run on 2026-12-08: `pnpm --filter @rent-nest/api typecheck` passed; `pnpm --filter @rent-nest/api build` passed.
- Verification run on 2026-12-08: `pnpm typecheck` passed for API and web; `pnpm build` passed for API and web. `pnpm install` completed after network permission; pnpm reported the optional Clerk shared build script as ignored.
- Core 3 verification run on 2026-12-08: official upgrade CLI completed; `pnpm typecheck` passed; `pnpm build` passed for API and web using a temporary syntactically valid publishable-key shape; no real credentials were read or committed.
- Core 3 CLI reported zero Device Trust status-handling instances and no additional source migration issues. Browser automation was unavailable, so email verification, Google sign-in, sign-in, sign-out, and a completed authenticated API request were not claimed as tested. A local API start was attempted, but the process was not reachable from the sandbox for the follow-up curl check.
- Session-flow verification on 2026-12-08: `pnpm typecheck` passed for API and web; `pnpm --filter @rent-nest/web build` passed and included `/profile`, `/sign-in`, and `/sign-up`. No real Google account or authenticated Clerk token was used, so successful Google sign-in, sign-out, refresh persistence and backend bootstrap are not claimed as completed tests.
- Web routes verified by build: `/`, `/listings`, `/listings/[id]`, `/sign-in`, and `/sign-up`.
- Clerk fix verification run on 2026-12-08: web typecheck passed; web production build passed with a syntactically valid temporary publishable-key shape; local dev logs showed the sign-up route compiled without the previous `useSession`/provider error. No real key was read or committed. The workspace does not contain `apps/web/.env`, so a real authenticated sign-up click remains environment-dependent.
- Dashboard verification run on 2026-12-08: `pnpm --filter @rent-nest/web typecheck` passed and `pnpm --filter @rent-nest/web build` passed; the build included `/dashboard`. No real Clerk browser session or live API/database data was used, so end-to-end sign-in redirect and populated dashboard rendering remain unclaimed.
- Live health endpoint checks were not run because no API server/database test environment was started.
- Existing Neon data, Clerk settings, Prisma schema, migrations, Docker configuration and health handlers were not changed.

## Git Progress
- Changes are uncommitted in the working tree; no commit was created.

## Feature Finalization
- Long-term listings are complete against the feature spec's Definition of Done. Live development database and Clerk-session checks remain environment-dependent follow-up verification.
