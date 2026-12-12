# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
Feature 08 — [AI] AI Property Description Generator (branch `feature/labiba-ai-description`, built on `feature/labiba-media-upload`)

## Current Goal
Let verified providers draft a grounded 120–180 word listing description with Google Gemini (default `gemini-3.5-flash-lite`; see Status) from the long-term listing form plus Bangla/English voice-to-text highlights, in English or Bangla, and review/edit it before saving.

## Feature 8 — AI Property Description Generator
**Status:** Implemented; automated checks pass; the generator was verified live against Gemini on 2026-12-12 with the `apps/api/.env` key. Model change: the spec's `gemini-2.5-flash` returns `404 "no longer available to new users"` for this key, so the default is now `gemini-3.5-flash-lite` (Google's recommended replacement), overridable with `GEMINI_MODEL`. Live results through `generateListingDescription`:
- English: 200 in ~1.0 s, 125 words, all facts grounded.
- Bangla from Bangla voice-style highlights: 200 in ~1.2 s, 94 whitespace-separated words, grounded.
- Remaining output-quality nits: the English draft still opened with "Welcome to…" despite the no-greeting rule; the Bangla draft ran below 120 words and transliterated "unfurnished" as "আনফাসার্ড".

Browser voice input (`SpeechRecognition`), read-aloud (`speechSynthesis`) and the spec's §7 demo checklist were not run in a browser.
**Verification (2026-12-12, Gemini fixes):** `pnpm --filter @rent-nest/api test` 65/65 passed; `pnpm --filter @rent-nest/api build` and `pnpm typecheck` passed.
**Verification (2026-12-12):** `pnpm --filter @rent-nest/api test` 57/57 passed (13 new in `description-generator.test.ts`). `pnpm --filter @rent-nest/api build` passed (exit 0). `pnpm typecheck` passed (API + web). `pnpm --filter @rent-nest/web build` passed, including `/dashboard/listings`.

## Feature 7 — Property Photo & Video Upload System
**Status:** Implemented and verified. The storage layer was verified live against the private Tigris bucket on 2026-12-12 (server-side presigned PUT, HEAD, signed GET and delete). The browser upload through `/dashboard/listings` to Tigris was then reported working by the user on 2026-12-12, which resolves the earlier 403. That browser check was the user's; it was not observed in this session.
**Verification (2026-12-10):** `pnpm --filter @rent-nest/api test` 41/41 passed (26 new media tests); `pnpm --filter @rent-nest/api build`, `pnpm typecheck` (API + web) and `pnpm --filter @rent-nest/web build` passed.
**Verification (2026-12-12):** `pnpm --filter @rent-nest/api test` 44/44 passed (3 new private-bucket tests). `pnpm --filter @rent-nest/api build` and `pnpm typecheck` (API + web) passed. `pnpm --filter @rent-nest/api storage:verify` against Tigris: PUT 200, HEAD matches, signed GET 200 with matching bytes, test object deleted. `pnpm --filter @rent-nest/web build` was not re-run this session.

## Feature 1 — Long-Term Listings
**Status:** Complete against `docs/feature-spec/06-longtermlisting.md`'s Definition of Done.
**Verification:** 15/15 API tests passed; API build, workspace typecheck, and web production build passed. No live Clerk session or database-backed CRUD was exercised.

## Completed
- **Feature 07 API:** added `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`; new `apps/api/src/listings/r2-storage.ts` (lazy S3-compatible client, presigned `PUT`, `HeadObject`, delete, MIME/size validator, file-name sanitizer). The API starts and tests run without storage env vars; media endpoints then return `503 MEDIA_STORAGE_NOT_CONFIGURED`.
- **Feature 07 endpoints:** `POST /api/v1/listings/:id/media/presign`, `POST /:id/media` (201), `PATCH /:id/media/reorder` and `DELETE /:id/media/:mediaId` (both return `{ media: [...] }`). All require a verified owning provider (`403 FORBIDDEN`), an existing listing (`404 LISTING_NOT_FOUND`), and DRAFT/REJECTED status (`409 LISTING_NOT_EDITABLE`). Limits: 15 items (`409 MEDIA_LIMIT_REACHED`), 2 videos (`409 VIDEO_LIMIT_REACHED`), images 10 MB, videos 50 MB.
- **Feature 07 integrity:** confirm validates the listing-scoped key, derives `fileUrl` on the server (with a public bucket the client value must match; with a private bucket it is ignored and stored as `null`), verifies the object exists in storage with an allowed type/size (deletes mismatches), and writes in a transaction holding a `SELECT … FOR UPDATE` row lock on the listing. Only images can be cover; exactly one cover is kept; delete renormalizes `displayOrder` and promotes the lowest-order image. Media rows are deleted before the R2 object; a failed object delete is logged, not surfaced. `storageKey` is never serialized.
- **Feature 08 API (2026-12-12):**
  - **Endpoint:** `POST /api/v1/listings/generate-description` (`requireClerkSession` + the same active verified PROVIDER check as `POST /api/v1/listings`). Returns `200 { success: true, data: { description } }`. Nothing is persisted; the provider saves through the normal draft flow.
  - **Validation (`apps/api/src/listings/description-generator.ts`):** accepts `title`, `propertyType` (Prisma enum), `city`, `area`, `streetAddress`, `monthlyRent`, `bedrooms`, `bathrooms`, `floorAreaSqFt`, `floorNumber`, `minimumLeaseMonths`, `securityDeposit`, `furnished`, `availableFrom` (YYYY-MM-DD), `tone` (`professional` default, `family`, `student`), `outputLanguage` (`en` default, `bn`) and `highlights` (≤ 2000 chars). Blank values count as absent, and numeric strings are accepted. Returns `400 VALIDATION_ERROR` with field details when no title, city or area is given, or a value is invalid.
  - **Grounded prompt:** a `systemInstruction` sets 120–180 words in the requested language and tone, Dhaka/Bangladesh context and the `BDT` prefix. It forbids inventing any amenity, utility, landmark or distance not in the facts or highlights, and asks for plain text output. The user message lists only the fields provided (absent fields are omitted) and quotes the highlights as data, so the model treats them as property facts, not instructions. Thinking is disabled (`thinkingBudget: 0`) and output is capped at 1024 tokens.
  - **Gemini call:** server-to-server `fetch` to `…/models/gemini-2.5-flash:generateContent`. The key is read from `GEMINI_API_KEY` at call time and sent in the `x-goog-api-key` header, never the URL. 20 s timeout. Missing key → `503 AI_SERVICE_NOT_CONFIGURED`. Upstream error status, 429 (rate-limit message), timeout (retry message) and empty/blocked responses → `502 AI_GENERATION_FAILED`. Stray markdown is stripped, and output is capped at the 10,000-char description limit.
  - **Gemini fixes after live testing (2026-12-12):**
    - **Model:** `GEMINI_MODEL` (restricted to `[a-z0-9.-]`, else the default) with default `gemini-3.5-flash-lite`. `gemini-3.5-flash` and `gemini-flash-latest` were also tried: 26–34 s (over the 20 s timeout) and intermittent 503 "high demand".
    - **Thinking setting by model family:** Gemini 3.x returned 400 for `thinkingBudget: 0`, so it gets `thinkingLevel: "minimal"`; Gemini 2.x keeps `thinkingBudget: 0`.
    - **Truncated output:** a `MAX_TOKENS` finish now returns 502, not a cut-off text. Without a thinking limit, `gemini-3.5-flash` returned junk truncated at the token limit.
    - **Key parsing:** `GEMINI_API_KEY` is trimmed and one pair of surrounding quotes is removed.
    - **Upstream errors:** non-200 responses log the HTTP status and full body (key redacted) and return `502 AI description service error (<status>): <Gemini message>`. Network errors return `(network): <reason>`.
    - **Prompt:** a new rule forbids mentioning any website, platform or company and greeting the reader. An earlier draft opened with "Welcome to Rent & Nest".
    - **Tests:** 8 new tests (65 total) cover the model override, Gemini 2.x thinking config, quoted keys, unsafe model names, upstream reasons for 400/403/404/429/500, key redaction, the network reason and `MAX_TOKENS`.
    - **Env:** `GEMINI_MODEL=` documented in `apps/api/.env.example`.
  - **Refactor:** `ListingServiceError` moved to new `apps/api/src/listings/errors.ts` (re-exported from `service.ts`) so the generator can use it without a circular import.
  - **Tests (`description-generator.test.ts`, stubbed global `fetch`):**
    - English and Bangla generation, including Bangla voice highlights.
    - Strict prompt payload: grounding rules, absent fields omitted, `BDT 18,000` formatting, injection-style highlights kept out of the system instruction, key in header not URL.
    - Defaults to professional/English; markdown cleanup.
    - `400` for missing context and for invalid tone, language or number; `403` for customers.
    - `503` for a missing key.
    - `502` for upstream 500, 429, a timeout and a blocked/empty response.
  - **Env:** `GEMINI_API_KEY=""` with comments added to `apps/api/.env.example`. There is no docker-compose file in the repo, so no pass-through was added.
- **Feature 08 web (2026-12-12):**
  - `apps/web/lib/api.ts`: `DescriptionTone`, `DescriptionLanguage` and `GenerateDescriptionPayload` types and a `generateListingDescription(token, data)` helper.
  - New `apps/web/components/listings/ai-description-assistant.tsx` and `ai-assistant.css`, rendered directly above the Description field in `/dashboard/listings` for both create and edit (reset per listing). It provides:
    - Voice language toggle (`English (US)` → `en-US`, `বাংলা (BD)` → `bn-BD`) and a Speak/Stop button using `SpeechRecognition`/`webkitSpeechRecognition`. Final speech is appended to **Highlights / Notes**, with a live "Hearing: …" preview and messages for blocked mic, no speech, network and unsupported language. Unsupported browsers get a disabled button and a hint.
    - Tone selector (Professional, Family-Friendly, Student / Bachelor) and output language selector (English, বাংলা).
    - **Generate with AI** with a spinner and an inline error banner, including a clear message when the key is missing. It maps the form (price→`monthlyRent`, address→`streetAddress`, floorAreaSqft→`floorAreaSqFt`; untouched 0 bedrooms/bathrooms are not sent) and fills the Description field. It asks before replacing a description the provider wrote, and reminds them to review before saving.
    - **Listen/Stop** read-aloud with `speechSynthesis`, picking a Bangla or English voice from the text and warning when no Bangla voice is installed.
  - Uses only existing brand variables and colours already in the stylesheet.
- **Provider navigation (2026-12-12):** signed-in header menu (`apps/web/app/components/auth-status.tsx`) now has a **My Listings** link to `/dashboard/listings` before **Account**. The `/dashboard` header (`apps/web/app/components/dashboard.tsx`) has a **Manage Listings** link next to **Profile**. Both reuse the existing `.auth-menu a` / `.dashboard-user a` styles. The links show for every signed-in user; `/dashboard/listings` itself still enforces the verified-provider check. `pnpm --filter @rent-nest/web build` passed.
- **Feature 07 S3-compatible / Tigris support (2026-12-12):**
  - **Configuration:** `r2-storage.ts` reads optional `S3_ENDPOINT` (falls back to `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`) and `S3_REGION` (default `"auto"`). `R2_ACCOUNT_ID` and `R2_PUBLIC_BASE_URL` are no longer required. `apps/api/.env.example` documents both and the private-bucket mode. Local `apps/api/.env` points at Tigris (`https://t3.storage.dev`, bucket `rent-nest-oroni`, no public base URL).
  - **Private buckets:** new `createPresignedDownloadUrl(storageKey, expiresInSeconds = 3600)` (`GetObjectCommand`). `publicUrlFor` returns `null` when `R2_PUBLIC_BASE_URL` is empty. In that case, presign returns a signed preview URL, confirm stores `fileUrl = null`, and `service.ts` gives every returned media item a fresh 1-hour signed GET URL. That covers listing reads (`/`, `/:id`, `/me`, create, update), confirm, reorder and delete. A signing failure is logged and falls back to the stored URL.
  - **Tigris compatibility:** a custom `S3_ENDPOINT` sets `forcePathStyle: true` (`https://t3.storage.dev/<bucket>/<key>`). The client uses `requestChecksumCalculation`/`responseChecksumValidation: "WHEN_REQUIRED"`. The presigned `PUT` sets only `Bucket`, `Key` and `ContentType` (no `ContentLength`), so only `host` is signed. Type and size are therefore enforced by the confirm-time `HeadObject` check, which deletes objects that break the limits, not at upload.
  - **Live verification tooling:** new `apps/api/scripts/verify-storage-upload.ts`, run with `pnpm --filter @rent-nest/api storage:verify`. It uses the API's own storage code and `.env` to presign a `PUT`, upload a test PNG, check it with HEAD and a signed GET, and delete it. Ad-hoc probes also returned 200 with browser-like `Origin`/`Referer` headers and an 8 MB body. The Tigris CORS preflight returns 200 allowing all origins, methods and headers.
  - **Web diagnostics:** `uploadFileToStorage` in `apps/web/lib/api.ts` now includes the store's XML error `Code`/`Message` in the error, e.g. `403 SignatureDoesNotMatch: …`.
  - **Tests:** `media.test.ts` mock gained `createPresignedDownloadUrl` and a `privateBucket` option. New tests cover the env config (Tigris endpoint, path-style URL, `host`-only signed headers, no checksum params, R2 public URL), private presign/confirm (`fileUrl` stored as `null`) and signed URLs on returned media.
- **Feature 07 web:** `lib/api.ts` media types/helpers plus an XHR upload with progress; new `components/listings/media-manager.tsx` (drag-and-drop, multi-select, client-side type/size/quota checks, per-file presign → upload → confirm progress, cover, ←/→ reorder, delete, clear storage-not-configured message, which still names "Cloudflare R2" in its text). `/dashboard/listings` opens the new draft in edit mode and scrolls to **Photos & Videos** after creation; editing a draft/rejected listing shows its media.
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
- Feature 08 browser verification: the API-side Gemini call is verified live. Still to do: run the spec's §7 checklist in Chrome or Edge. Steps: Bangla voice → Highlights; English and Bangla generation without invented amenities; Listen; edit a word; **Save draft** and confirm it persists in PostgreSQL.
- Feature 08 follow-ups: no rate limit on `generate-description` (each call uses Gemini quota); the Highlights / Notes text is not saved with the listing; word count (120–180) is requested in the prompt but not enforced server-side; the spec (`docs/feature-spec/08-…`) still names `gemini-2.5-flash` and should be updated to the new default.
- Feature 07: reorder/cover/delete and public card, map popup and detail-gallery rendering with real uploaded media have not been explicitly re-checked after the Tigris switch.
- Feature 07 follow-ups:
  - Orphaned objects (presigned but never confirmed, or failed deletes) have no cleanup job; with `host`-only signing, unconfirmed uploads are not size-limited by the store.
  - Private-bucket signed GET URLs expire after 1 hour; a page left open longer shows broken media until reload.
  - The web "storage not configured" message still mentions Cloudflare R2.
  - Public images use plain `<img>` (no `next/image` remote pattern).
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
- Feature 08 session on 2026-12-12 on `feature/labiba-ai-description` (confirmed with `git branch --show-current`; `feature/labiba-media-upload` at `fde28aa` is an ancestor, so the Feature 07 Tigris work is included). No Prisma schema, migration or `apps/mobile` changes. The spec lives at `docs/feature-spec/08-ai-property-description-generator.md`, not `docs/features/`. New files: `apps/api/src/listings/description-generator.ts`, `description-generator.test.ts`, `errors.ts`; `apps/web/components/listings/ai-description-assistant.tsx`, `ai-assistant.css`. Modified: `apps/api/src/listings/routes.ts`, `service.ts`, `apps/api/.env.example`, `apps/web/lib/api.ts`, `apps/web/app/dashboard/listings/page.tsx`. Build-regenerated `apps/web/tsconfig.tsbuildinfo` and `apps/web/next-env.d.ts` were reverted. No live Gemini request was made.
- Feature 07 Tigris session on 2026-12-12: no Prisma schema, migration or `apps/mobile` changes. Files changed: `apps/api/src/listings/r2-storage.ts`, `apps/api/src/listings/service.ts`, `apps/api/src/listings/media.test.ts`, `apps/api/.env.example`, `apps/api/package.json` (`storage:verify` script), new `apps/api/scripts/verify-storage-upload.ts`, `apps/web/lib/api.ts`. The verify script sits outside the API `tsconfig` `include` (`src/**`), so it is run by `tsx` but not type-checked by `build`/`typecheck`. A typecheck-regenerated `apps/web/tsconfig.tsbuildinfo` was reverted. Live Tigris calls used the local `.env` credentials; no credentials were written to tracked files.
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
- Feature 07 Tigris work is committed on `feature/labiba-media-upload` (`fde28aa`).
- Feature 08 changes are uncommitted on `feature/labiba-ai-description`; no commit was created.

## Feature Finalization
- Long-term listings are complete against the feature spec's Definition of Done. Live development database and Clerk-session checks remain environment-dependent follow-up verification.
