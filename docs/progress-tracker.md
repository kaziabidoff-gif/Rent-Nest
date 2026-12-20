# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Full project health check — 2026-12-20
- Root `pnpm.cmd typecheck` passed for API, web, and mobile. API tests passed 282/282; web tests passed 39/39. API build passed.
- Prisma schema validation passed; all 10 migrations are applied. Local web and API health endpoints returned HTTP 200; API readiness reported the database connected.
- Root lint completed with 0 errors and 13 warnings in unchanged web files. API and mobile have no lint tasks; mobile has no test script.
- Did not run the Next.js production build because a dev server is already using the shared `.next` output directory. Existing worktree changes were preserved.

## Local development run — 2026-12-20
- Added a VS Code `Run Rent & Nest Web and API` task using the existing API environment file without copying credentials into task configuration. Verified the web home/sign-in pages and API health endpoints return HTTP 200; database readiness is healthy.

## Dependency review - 2026-12-20
**Status:** Manifest and lockfile inspection complete; registry-based outdated/security checks could not be completed in this environment.
- Confirmed root, web, mobile, and API workspace importers are present in `pnpm-lock.yaml` and locked versions satisfy their declared ranges, including Expo SDK 58 and matching Prisma CLI/client 7.10.1.
- No `node_modules` directories were available, so installed dependency state could not be inspected.
- `pnpm.cmd --version` reported 12.26.0. `pnpm list -r --depth -1` found all four workspaces. `pnpm outdated -r` and `pnpm audit --prod` stalled while attempting registry access and were interrupted; current update and vulnerability status remains unknown.

## Host application optional ID/photo — 2026-12-20
- Kept the host ID/photo upload available but optional in the form and API. Re-applications that omit a replacement retain the existing document; admin document access is unchanged. The existing Prisma field is nullable, so no migration is needed.
- Added API regression tests for submitting without a document and retaining a document during re-application. API typecheck and all 272 API tests passed; web typecheck, all 39 web tests, and ESLint on changed host UI/localization files passed.
- Uploading/replacing a document still requires configured storage credentials; optional submissions do not.

## AI Rent Price Coach — Cloudflare Workers AI free allocation
- Switched the coach explanation from Anthropic to Cloudflare Workers AI using `@cf/meta/llama-3.1-8b-instruct`; Gemini and other AI features are unchanged. The API still computes quartiles from other providers' active published BDT listings and requires at least three comps. Hosts can explicitly copy the typical median; prices are never changed automatically.
- Added the coach to both host listing forms and documented its comparison rules and limitations. No schema migration or dependency was needed.
- Cloudflare Workers AI provides 10,000 free Neurons per day; the free plan fails requests after the daily allocation is exhausted. The API needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in `apps/api/src/.env`. API typecheck, focused coach tests (11/11), and `git diff --check` passed; live provider calls remain unverified.

## Feature 15 — Provider Analytics Reports (2026-12-20, branch `feature/labiba-provider-analytics`)
**Status:** spec steps 1–2 (backend) and step 3 (frontend) done; waiting for the user's confirmation before any further step. Steps 1–2 were committed by the user; step 3 is uncommitted.
- **Step 3 frontend:** `/admin/reports` now renders the report instead of the "Coming soon" card. The admin nav entry is renamed from "Reports & disputes" (marked soon) to **Provider reports**; disputes are not part of this feature.
  - **Files:** new `apps/web/features/analytics/`: `api.ts` (typed client for the three endpoints), `format.ts` (query, BDT/percent/rating formatting, bucket labels, chart scaling), `format.test.ts` (8 tests), `components/analytics-report.tsx`, `components/trend-chart.tsx`, `analytics.css`. Modified: `apps/web/app/admin/reports/page.tsx`, `apps/web/features/admin/components/admin-shell.tsx`.
  - **Filters:** date range segmented control (7d / 30d / 90d / 12m / Custom), listing type select, and a provider filter set by clicking a provider in the table (removable chip). A custom range waits for **Apply** and is checked in the browser with the API's rules (both dates, from ≤ to, ≤ 366 days).
  - **Export CSV:** fetches `providers.csv` with the Bearer token and saves it under the server's filename (a plain link cannot send the token).
  - **Summary cards:** listings, bookings, gross booking value (BDT), conversion rate, inquiries, visits, reviews and average rating, favourites.
  - **Charts:** SVG bar chart with a metric switcher (bookings, gross value, inquiries, visits, new listings, reviews, favourites), hover titles and a "Show data table" fallback. No chart library was added. Also status-share bars for listings and bookings.
  - **Top providers table:** paged at 10 rows, ranked by gross booking value.
  - **States:** loading, error with "Try again", empty table, "no activity" notice, per-metric "none in this period" chart state, and export errors.
  - **Reuse:** `PageHead`, `LoadState`, `Feedback`, `Pager`, `Segmented`, `StatusBadge`, `useAdminData`/`useAdminAction` and existing admin CSS classes and colour variables.
  - **Not built:** a Top Listings table, because the API returns no per-listing data. Adding it needs a backend change.
  - **Verified (step 3):** `pnpm typecheck` (API, web, mobile) and `pnpm --filter @rent-nest/web build` passed (`/admin/reports` built). `pnpm --filter @rent-nest/web test` 39/39 passed. ESLint on the changed files gave 0 problems. Not verified: the page in a browser with a real admin Clerk session and data.
- **Endpoints** (new `apps/api/src/modules/analytics/`, mounted in `modules/index.ts` at `/api/v1/admin/analytics`, before the general admin router). All use `requireClerkSession` + the shared `createRequireAdmin`:
  - `GET /overview`: listing status breakdown, bookings by status, gross booking value, conversion rate, inquiries, visits, reviews with average rating, favourites, and trend buckets.
  - `GET /providers`: per-provider table, paged.
  - `GET /providers.csv`: the same table as a download.
- **Filters:** `period` (`7d`/`30d`/`90d`/`12m`/`custom`, default `30d`), `from`/`to` (custom only, max 366 days), `providerId` (a ProviderProfile id), `listingType`. Days are Asia/Dhaka calendar days. Buckets are daily up to 31 days, 7-day up to 92 days, then monthly.
- **Definitions:**
  - Gross booking value is `Booking.totalPrice` for CONFIRMED and COMPLETED bookings only.
  - Activity counts are records created in the range; the listing breakdown is current status.
  - Visits link to listings through their inquiry.
  - Reviews count only public ones (published, visible, not deleted).
- **Spec deviations:** the spec asks for Zod, but the API has no Zod dependency, so validation is hand-written like the other modules. The spec gives no endpoint list or response shapes; the ones above were designed from its overview.
- **Verified (steps 1–2):** 22 new tests in `analytics.test.ts`; `pnpm --filter @rent-nest/api test` 262/262; `pnpm typecheck` and `pnpm --filter @rent-nest/api build` passed. Docker was down, so the queries were **not** run against a real PostgreSQL database.
- **Limits:** rows are aggregated in memory (fine for about a year of data; a SQL `GROUP BY` would be needed at much larger scale).
## Session Notes
- 2026-12-19: Fixed browser booking requests being blocked by API CORS preflight: booking POSTs include `Idempotency-Key`, so the API now allows that header. Restart the API process for the change to take effect.

## Project Structure Refactor (2026-12-19, branch `refactor/feature-structure`)
Adopted the feature-based layout described in `docs/project-structure.md`. File moves and import rewrites only; no behaviour change.
- **API:** `src/modules/<feature>/` (routes registry in `modules/index.ts`, `app.ts` now generic), `src/core/` (db, rate-limit, caches), `listings/` grouped into `media/`, `ai-description/`, `search/`, `short-term/`. `prisma/schema.prisma` split into `prisma/schema/*.prisma` (10 domain files + base); `prisma.config.ts` points to the folder.
- **Web:** `features/<feature>/` (components, api, css, tests) and `shared/` (api client, i18n, shell, ui, mode). `lib/api.ts` split into `shared/api/client.ts`, `features/listings/api.ts`, `features/favourites/api.ts`, `features/map/api.ts`. List URLs `/bookings`, `/inquiries`, `/visits` and `/provider/{bookings,inquiries,visits}` now redirect to `/dashboard/*` and `/host/*`; the detail pages are unchanged. Web test script globs updated.
- **Docs:** `docs/project-structure.md`, `docs/progress/` (personal tracker template), `docs/walkthroughs/` (MAISHA walkthroughs moved), `.github/CODEOWNERS` template (owners commented out until real usernames are filled in).
- **Verified:** API `tsc`, 158/158 tests, compiled `dist/app.js` loads; `prisma validate`/`generate`; schema folder has identical lines to the old file and `migrate deploy` + `migrate diff` on a fresh PostgreSQL 16 shows no drift; web `tsc`, 12/12 tests, lint 0 errors, `next build`.
- **Not done (see project-structure.md):** mobile restructure, per-feature i18n dictionaries, import-boundary lint rule, `packages/contracts`, splitting the listings router, real CODEOWNERS. Other members' open branches must rebase onto this before merging (paths changed).

## Integration Merge (2026-12-18, branch `integration/all-features`)
Merged into integration: `feature/reviews-ratings` (includes `feature/short-term-booking-request`), `features/ui-ux-redesign`, `feature/long-term-inquiries-visits` (`main` and the other remote branches were already contained).
- **Verified:** `prisma validate`; all 9 migrations applied to a fresh PostgreSQL 16 container and `migrate diff` against `schema.prisma` shows no drift; seed runs; API boots against it (`/health/ready`, public listings, new routes return expected 200/400/401); API `tsc` + 158/158 tests; web `tsc`, 12/12 tests, `next build`; web lint 0 errors (10 pre-existing `<img>` warnings).
- **Decisions:** `feature/long-term-inquiries-visits` carried an older, thinner bookings/availability implementation; the fuller booking code from the reviews/booking branch was kept and only inquiries/visits (routes, pages, schema, migration) were added. The redesign deleted `auth-status.tsx`; the placeholder "Coming soon" pages `/dashboard/bookings` and `/host/bookings` now render the real bookings lists, and new `/dashboard/inquiries`, `/dashboard/visits`, `/host/inquiries`, `/host/visits` tabs (EN/BN labels) link to inquiries and visits. Fetch-on-mount effects in the booking/review/inquiry/visit components carry a justified `eslint-disable` for `react-hooks/set-state-in-effect`.
- **Open:** signed-in browser flows (booking, review, inquiry, visit) with a real Clerk session are unverified. Sections below keep both sides of the merge and still have duplicate headings.

## Current Phase
All feature branches are integrated on `integration/all-features`: listings, search/favourites, media upload, AI descriptions, admin dashboard, neighbourhood insights, role dashboards/host mode/landing/i18n, short-term bookings, reviews & ratings, and long-term inquiries & visits.
AI Smart Property Matching (Cohere, `/matching`) is merged in too, ported to `modules/matching`.
2026-12-19: also merged `feature/ai-property-matching`, `maisha/ai-chatbot-assistant` (`/api/chat`, widget) and `maisha/notifications-calendar-reminders` (`/api/notifications`, `/api/reminders`, Resend, new `Reminder` migration). Checks: API tsc + 240/240 tests, web tsc + 26/26 tests + lint (0 errors) + `next build`. Not verified: the new migration on a fresh database (Docker was down), and the chatbot, matching and reminder flows with real Gemini/Cohere/Resend keys. Maisha's code was then moved into the repo structure: `apps/api/src/modules/{chatbot,reminders}` (mounted in `modules/index.ts`) and `apps/web/features/{chatbot,reminders}`. After that: all 10 migrations applied to a fresh PostgreSQL 16 with no drift, API boots and routes respond, 240/240 API and 32/32 web tests pass, web/mobile typecheck and build clean.

## Current Goal
Verify the integrated app end to end with real Clerk sessions, then merge into `main`.

## Completed
- **Module 2 (2026-12-12):** unified search on `GET /api/v1/listings` (`apps/api/src/listings/search.ts`): `q`, `city`, `area`, `type`, `category` (list), `propertyType`, `minPrice`/`maxPrice`, `minCapacity`, `bedrooms`, `amenities` (all must match, max 10), `sort` (`newest`/`price_asc`/`price_desc`, allow-listed, `id` tie-breaker), `page`/`limit` (default 20, max 50), map bounds. Response `{ success, data, pagination: { page, limit, total, totalPages } }`; invalid filters → 400 `VALIDATION_ERROR` with field details. Only PUBLISHED listings.
- **Module 2:** favourites API at `/api/v1/favourites` (`apps/api/src/favourites/`): `GET` (published only, newest first, max 200), `POST /:listingId` (201 new / 200 already saved; 404 for unpublished, unknown or malformed IDs), `DELETE /:listingId` (idempotent). `requireClerkSession` + `bootstrapUser`; the user ID always comes from the session. Uses the existing `Favorite` model; no migration.
- **Module 2:** web `/listings` filter bar + "More filters" drawer (URL-synced GET form, active-filter badge, result count, Previous/Next, Clear all, validation message); `/dashboard` search sends Location/Type/Category, and all six category tiles map to real filters; shared `ListingCard` with a heart button; labelled heart on the detail page; `FavouritesProvider` (one load, optimistic toggle with rollback and message); `/favourites` page; "Saved" nav link. `getMapListings` requests `limit=50` to keep the map's previous result count.
- **Module 2:** tests: `search.test.ts` (15), 4 new search route tests in `routes.test.ts`, `favourites/routes.test.ts` (7). `isUuid` moved to `apps/api/src/lib/uuid.ts` (no DB import, so pure modules stay unit-testable).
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
- **Module 1 (2026-12-11), schema:** added `ShortTermCategory`, `PricingUnit` and `ExtraChargeType` enums; added `category`, `pricingUnit`, `sessionDurationMinutes`, `rules`, `cancellationPolicy` to `ShortTermDetails` and made `capacity` required; added `ListingExtraCharge` model. Prisma client regenerated.
- **Module 1, migration APPLIED to Neon (2026-12-12):** `apps/api/prisma/migrations/20261211000000_short_term_venue_listings/migration.sql` (approved by team lead). Runs in one explicit transaction; adds `category`/`pricing_unit` as nullable, backfills existing rows, then adds NOT NULL, CHECK constraints (capacity > 0, duration ≤ 2 days, min ≤ max, charge amount ≥ 0), the `listing_extra_charges` table and 18 idempotent facility rows.
- **Module 1, API:** added `apps/api/src/listings/{errors,validation,serializers,provider-service,provider-routes,amenity-routes}.ts`. New routes: `GET/POST /api/v1/provider/listings[/short-term]`, `GET/PATCH /api/v1/provider/listings/:id`, public `GET /api/v1/amenities`. Public listing routes now return `shortTermDetails`, `extraCharges`, sorted `amenities` and all `media` (no `storageKey`); Decimal fields are JSON numbers. Added a JSON error handler in `app.ts` for malformed bodies.
- **Module 1, web:** `/provider/venues`, `/provider/venues/new`, `/provider/venues/[id]/edit` (create, draft, submit for review, edit, archive with confirmation); `/listings/[id]` shows category, dynamic price unit, capacity, duration limits, session length, extra charges, facilities, rules, cancellation policy and image gallery; listing cards show the correct price unit; header has a "My venues" link. `lib/api.ts` rewritten with full types and provider client functions; labels/formatting in `lib/listing-format.ts`.
- **Module 1, docs:** `docs/walkthroughs/MAISHA_WALKTHROUGH.md` added.
- **Module 1, listing photos (2026-12-13):** no schema change; uses the existing `ListingMedia` model.
  - Seed: `apps/api/prisma/seed-media.ts` + `apps/api/prisma/seed.ts` add one idempotent cover per seeded **short-term** listing only (`b1000000-…-0007` Event Space in Gulshan, `…-0008` Furnished Short Stay in Banani; long-term listings are never seeded, and a `listingType` check skips anything that is not `SHORT_TERM`): `mediaType IMAGE`, `isPrimary true`, `displayOrder 0`, `storageKey seed/<listingId>/cover.jpg`, verified Unsplash `fileUrl` (HTTP 200 image/jpeg). Upserts by `storageKey`; if a listing already has another primary photo, the seed photo is added after it instead of replacing it. New scripts: `pnpm --filter @rent-nest/api db:seed` and `test` (same lines as `features/interactive-map`).
  - API: optional `coverPhotoUrl` on `POST /provider/listings/short-term` and `PATCH /provider/listings/:id` (https only, ≤ 2048 chars, no credentials/whitespace; `null` or empty clears it). Logic in `apps/api/src/listings/cover-photo.ts`. URL covers are stored as `external/<listingId>/cover-<uuid>`; a new URL never overwrites an uploaded (R2) cover: it becomes the primary at `displayOrder 0` and the other rows move down one. Clearing removes only `external/` rows. A cover change counts as a content edit (published → `PENDING_REVIEW`). Public and provider reads order media `isPrimary` first, then `displayOrder`, then `createdAt`.
  - Web: "Cover photo URL" field with live preview on the venue create/edit form; `ListingPhoto` (`apps/web/app/components/listing-photo.tsx`) shows the cover on `/listings` and `/dashboard` cards, and the detail page hero uses it; all fall back to the green gradient when there is no image. Cover = primary IMAGE, else first IMAGE (`coverImageUrl` in `lib/api.ts`; videos are never used as a cover).
  - Tests: `apps/api/src/listings/cover-photo.test.ts` (11 tests: URL parsing, plan cases, request parsing).

## In Progress
- **Module 2 — browser verification pending:** the signed-out heart → sign-in redirect and signed-in save/un-save, `/favourites` and two-account privacy (walkthrough steps 5–9) were not run with a real Clerk session. API checks (read-only, against Neon) and server-rendered page checks were run.
- **Module 2 — known limits:** price range compares stored prices across units (UI warns); keyword search uses `contains` (no trigram index); favourites list has no pagination (max 200); the mobile app's categories and Saved tab are unchanged; search history is not recorded.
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
- Review API, completed-booking eligibility, server-side Gemini audit hook, manual moderation/report queue, listing rating summaries, and customer review screens are implemented on `feature/reviews-ratings`.
- 2026-12-20 customer review follow-up: added a dashboard My Reviews entry with approval-status totals and listing cover images; added public review sorting and report reason categories; surfaced eligibility lookup failures. Reused the existing review API, schema, media presenter and moderation workflow; no database migration. Final checks: API typecheck/build and 270/270 tests; web typecheck, 39/39 tests and changed-file ESLint passed. Live Clerk/database/Gemini flows and web production build remain unverified (the local Next dev server is using `.next`).
- 2026-12-20 host ID/photo upload diagnosis: `r2Storage.isConfigured()` is false with the documented `src/.env` path because required storage configuration is absent. Host application document presigning therefore returns `503 STORAGE_NOT_CONFIGURED`. Retest after storage credentials are added privately and the API is restarted.
- Review domain tests, workspace typecheck, Prisma validation/generation and production build passed. PostgreSQL migration and database-backed lifecycle checks remain pending.
- Live Gemini flag behavior and authenticated Clerk customer/admin flows require configured non-production credentials.
- Short-term booking API, database protection, lifecycle updates, in-app notifications, customer/provider pages, and focused domain tests are implemented on `feature/short-term-booking-request`.
- Non-production database migration and end-to-end authorization/notification/concurrency verification remain pending.
- Analyzed the existing Clerk identity mapping, published-listing API, web listing pages, Prisma booking/cancellation models, API conventions and project role requirements for the assigned short-term booking/cancellation feature.
- Created `docs/feature-spec/06-Short-term-booking.md`, distinguishing repository facts from booking policy decisions and recording the approved implementation scope.
- Added long-term inquiry submission/history, provider management and message threads, plus in-app notifications using the existing inquiry/message/notification models.
- Added long-term visit requests, listing availability checks, one-hour provider conflict protection, provider decisions and alternative-time proposals, customer reschedule/cancellation requests, idempotency and visit history.
- Reused weekly availability validation across booking and visit flows; listing detail responses include a provider display name without provider contact data.
- Added `docs/feature-spec/07-long-term-inquiries-visits.md`, visit schema changes and migration `20261216000000_long_term_inquiries_visits`.

## In Progress
- Short-term booking implementation: approved provider-approval, exclusive inventory, no-payment, immediate pre-start customer cancellation, 24-hour expiry, automatic completion, in-app notification and verified-provider policies. API routes, lifecycle processing, overlap migration and web customer/provider screens are implemented. Workspace typecheck and build pass. Database/browser integration remains pending because the API's configured database URL points to localhost:5432, where no PostgreSQL server is listening.
- Booking form now previews availability and server-calculated BDT price before submission. Date/time input is interpreted explicitly in the approved Asia/Dhaka timezone and rejects invalid calendar values.
- Long-term inquiry and visit API/web flows are implemented. Defaults: listing weekly availability, one-hour visits, and provider approval for customer cancellations/reschedules. Migration and authenticated database integration remain pending; only availability-rule unit tests are automated.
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
- Module 2: run walkthrough steps 5–9 (`docs/walkthroughs/MAISHA_MODULE2_WALKTHROUGH.md`) with a real Clerk session, then push `maisha/search-filters-favourites` and open a PR.
- **Module 2 — Unified Search, Filters & Favourites (planning, 2026-12-12):** plan proposed, awaiting approval. Findings: the `Favorite` model and `favorites` table already exist (baseline migration), so no migration is needed for favourites; `origin/features/interactive-map` already adds a `buildPublishedWhere` filter builder (q, city, type, propertyType, min/max price, bedrooms, map bounds) and a shared `ListingCard`, and merging it into this branch conflicts in 9 files (API routes, validation, app.ts, web api.ts, listings pages, auth-status, .env.example, this tracker). Recommended: merge that branch first, then extend its filter builder. **Approved 2026-12-12** (all four points: merge first; any signed-in user may save favourites; numeric prices in the unified serializer; page route `/favourites`).
- Reconcile `maisha/short-term-venue-listings` with `features/interactive-map` (coordinate columns + seed.ts) before merging to `main`. — done on `maisha/search-filters-favourites` (2026-12-12); merge that branch rather than Module 1 alone.
- Admin listing moderation endpoints (approve/reject → `PUBLISHED`/`REJECTED` with `ModerationRecord`) — needed before any provider listing can go live without manual DB edits.
- R2 media upload for listings.
- API tests for provider listing validation, ownership (404 for other providers' listings) and status transitions.
- Configure `apps/web/.env` from the safe placeholders and run the API plus web dev servers together.
- Add listing API tests and seeded development records without touching production Neon data.
- Add isolated API tests with mocked Clerk and Prisma dependencies for missing/invalid/valid tokens, bootstrap concurrency, conflicts, inactive users, and role-escalation attempts.
- Provider listing CRUD, media, favourites and payments remain outside this implementation. No Expo/mobile app or Google Calendar integration currently exists in the workspace.

## Up Next
- Typecheck and build the API and web packages in an environment with Node.js and pnpm.
- Validate and apply the PostgreSQL migration against a non-production database; verify Clerk customer and provider flows with configured test accounts.
- Add focused automated tests for booking authorization, state transitions, availability and concurrent reservation conflicts.
- Continue existing authentication/dashboard verification and test follow-up as environment access permits.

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
- Feature 08 session on 2026-12-12 on `feature/labiba-ai-description` (confirmed with `git branch --show-current`; `feature/labiba-media-upload` at `fde28aa` is an ancestor, so the Feature 07 Tigris work is included). No Prisma schema, migration or `apps/mobile` changes. The spec lives at `docs/feature-spec/08-ai-property-description-generator.md`, not `docs/features/`. New files: `apps/api/src/listings/description-generator.ts`, `description-generator.test.ts`, `errors.ts`; `apps/web/components/listings/ai-description-assistant.tsx`, `ai-assistant.css`. Modified: `apps/api/src/listings/routes.ts`, `service.ts`, `apps/api/.env.example`, `apps/web/lib/api.ts`, `apps/web/app/dashboard/listings/page.tsx`. Build-regenerated `apps/web/tsconfig.tsbuildinfo` and `apps/web/next-env.d.ts` were reverted. No live Gemini request was made.
- Feature 07 Tigris session on 2026-12-12: no Prisma schema, migration or `apps/mobile` changes. Files changed: `apps/api/src/listings/r2-storage.ts`, `apps/api/src/listings/service.ts`, `apps/api/src/listings/media.test.ts`, `apps/api/.env.example`, `apps/api/package.json` (`storage:verify` script), new `apps/api/scripts/verify-storage-upload.ts`, `apps/web/lib/api.ts`. The verify script sits outside the API `tsconfig` `include` (`src/**`), so it is run by `tsx` but not type-checked by `build`/`typecheck`. A typecheck-regenerated `apps/web/tsconfig.tsbuildinfo` was reverted. Live Tigris calls used the local `.env` credentials; no credentials were written to tracked files.
- Feature 07 session on 2026-12-10: no Prisma schema, migration or `apps/mobile` changes. The spec file is `docs/feature-spec/07-Property_Photo_&_Video_Upload_System.md`. `pnpm add` reported `crypto-js@4.2.0` deprecated; it comes from the existing mobile `@clerk/expo` dependency, not the new AWS SDK packages. No live R2, database, browser or Clerk-session test was run.
- Long-term listing verification on 2026-12-09: API unit and mocked route tests passed (15/15); workspace `pnpm typecheck`, API build and web production build passed, with `/dashboard/listings` included. Tests verify public list/detail omit exact coordinate fields, list bounds filter `publicLatitude`/`publicLongitude`, provider authorization/edit rules, stable public coordinates on unchanged edits, and subtype integrity. No live Clerk session or database-backed provider CRUD was exercised.
- The API schema's installed `PropertyType` enum is `HOUSE`, `APARTMENT`, `ROOM`, `OFFICE`, `HALL`, `VENUE`, `STAY`, `OTHER`; validation and UI follow that enum because the feature spec's example values do not match Prisma.
- The web `.env.example` contained credential-like values during this session; restored safe Clerk placeholders and the local API URL example.
- Interactive-map verification on 2026-12-09: Prisma client generation, API typecheck, web typecheck, and web production build passed after isolating Leaflet behind a client-only dynamic import. No live database, Nominatim, Overpass, or browser interaction test was run.
- Provider listing CRUD, media, favourites, and payments remain outside this implementation.

## Up Next
- Apply the reviews migration in a non-production PostgreSQL database and verify duplicate, ownership, report and moderation workflows end to end.
- Verify Gemini flag handling with a test key and confirm administrator decisions and notifications in a Clerk test session.
- Apply and validate the booking migration in a non-production PostgreSQL database.
- Add database-backed tests for booking ownership, cancellation, provider decisions, notifications and concurrent overlapping requests.
- Verify the web flow with Clerk customer/provider test accounts.

## Architecture Decisions
- Clerk remains the only authentication provider; the backend maps the verified Clerk subject to the application `User`.
- Booking persistence adds a nullable unique idempotency key and a PostgreSQL migration with booking-range and exclusive-inventory constraints.
- Client-supplied IDs and roles are not accepted; new users receive only `CUSTOMER`.
- Booking policy and API contract are recorded in `docs/feature-spec/06-Short-term-booking.md`.
- Exclusive inventory uses a PostgreSQL exclusion constraint for pending-provider and confirmed bookings; online payment is not part of this implementation.
- Reviews are limited to completed short-term bookings, one per booking. Public ratings include only published, visible, non-deleted reviews.
- Reviews publish when Gemini returns a clean result; flagged or failed/unavailable audits are logged and held for manual administrator review. Administrator decisions are persisted separately from AI flags.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- Database-backed authorization, notification, migration, and concurrency checks require a non-production PostgreSQL database and Clerk test accounts.
- Database-backed review authorization/moderation checks and live Gemini audit verification require a non-production PostgreSQL database, Clerk test sessions and a Gemini test key.

## Session Notes
- 2026-12-18: Added isolated Cohere property matching with a public POST endpoint, published long-term listing hard filters, Cohere embed/rerank integration, responsive natural-language search UI, safe error/no-results states, and `COHERE_API_KEY` placeholder. No DB schema change; embeddings are requested per search. API and web typechecks passed. Cohere live calls require a configured key.
- 2026-12-16: Implemented the review/rating feature on `feature/reviews-ratings`: completed-short-term-booking eligibility; unique booking association; review create/list/edit/soft-delete/report routes; live average/count/distribution; paginated public listing section; customer review management; AI content audit logging and flag handling; administrator moderation queue and notifications. Prisma schema validation/generation, workspace typecheck/build and 11 domain tests passed. Database migration and authenticated/Gemini integration checks remain outstanding.
- 2026-12-16: Implemented the short-term booking flow on `feature/short-term-booking-request`: server availability/price calculation, customer create/list/detail/cancel routes, provider list/approve/reject routes, notification records, 24-hour expiry and completion lifecycle, customer/provider screens, idempotency and PostgreSQL overlap protection. Prisma generation/schema validation, workspace typecheck/build, and 6 domain tests passed. Migration has not been applied; DB/Clerk integration tests remain outstanding.
- Booking and cancellation use existing Prisma entities and approved policy decisions documented in `docs/feature-spec/06-Short-term-booking.md`.
- Exclusive inventory uses a PostgreSQL exclusion constraint for pending-provider and confirmed bookings; no online payment is part of this implementation.
- Long-term visits use the existing listing weekly availability rules, blocked periods, one-hour slots and provider-scoped PostgreSQL advisory transaction locks. Feature decisions are recorded in `docs/feature-spec/07-long-term-inquiries-visits.md`.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- Inquiry/visit end-to-end and database concurrency tests need a non-production PostgreSQL database and Clerk test session.

## Session Notes
- 2026-12-16: Implemented long-term inquiry/message and visit workflows, API routes, ownership/role checks, in-app notifications, visit state/history transitions, idempotent visit requests, one-hour provider conflict protection, shared weekly availability validation and customer/provider web pages. Added migration `20261216000000_long_term_inquiries_visits` and 3 availability unit tests. `pnpm.cmd typecheck`, `pnpm.cmd build`, API unit tests and Prisma schema validation passed. No migration was applied; database/Clerk end-to-end and authorization/state/concurrency integration tests remain outstanding. Used the recommended one-hour/provider-approval defaults after the clarification window elapsed.
- 2026-12-16: Resumed the existing booking feature implementation. Updated the short-term booking form to show the API availability/price preview and convert `datetime-local` values from Asia/Dhaka (UTC+6), independent of the visitor's browser timezone. `pnpm.cmd typecheck` and `pnpm.cmd build` passed for API and web. Direct `pnpm` invocation was blocked by the PowerShell execution policy; `.cmd` shim worked. Automated booking tests and live database/browser flows remain outstanding; no migration was applied.
- 2026-12-12: Replaced database and Clerk credentials found in both committed `.env.example` files with safe placeholders. Use rotated credentials in ignored local `.env` files; no database migration was applied.
- 2026-12-11: Implemented short-term booking API, exclusive-period database protection, lifecycle expiry/completion, persisted in-app notifications, and customer/provider web flows according to the user's approved policies. `pnpm typecheck` could not run because `pnpm` is not installed; `node`, `npm`, and repository `node_modules` are also absent. No tests or database migration were run.
- 2026-12-12: After Node/pnpm setup, fixed Express 5 route parameter type errors. `pnpm typecheck` and `pnpm build` both pass for API and web. Prisma migration status could not be read because the configured `DIRECT_URL` resolves to localhost:5432 and no local PostgreSQL server is listening. No database migration was applied.
- 2026-12-11: Analysis/specification phase only. No application code or database changes made. The project has `docs/progress-tracker.md` and `docs/issu-sol.md`; no separate `issue-solution.md` was found. The issue log was not changed because no implementation issue/solution was encountered in this phase.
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

## Feature 09 — Admin Dashboard (branch `feature/admin-dashboard`, 2026-12-13)
**Status:** In progress. Built and checked; not yet tried in a browser with a signed-in admin. Uncommitted.
- **Decisions (approved):** same Clerk sign-in; admin power only from the `ADMIN` role in PostgreSQL, checked on every `/api/v1/admin` request; header "Admin mode" switch for admins (navigation only); web only; Charcoal admin bar + Warm Sand accents, no new colours; no schema change. Spec: `docs/feature-spec/09-admin-dashboard.md`.
- **First admin:** `pnpm --filter @rent-nest/api admin:grant <email>` (new `apps/api/scripts/grant-admin.ts`) run once for the project owner's account on 2026-12-13; confirmed exactly 1 admin in the database.
- **API:** `apps/api/src/admin/` (`middleware.ts` ADMIN check, `validation.ts`, `service.ts`, `routes.ts`): overview, users (search, details, edit profile, activate/deactivate, roles), providers (verify/reject/pending; verifying grants `PROVIDER`), listings (any status, detail with signed media and history, approve → PUBLISHED / reject / flag → PENDING_REVIEW, each writing a `ModerationRecord`), notifications (one user, many users or an audience), moderation history. Guards: no self-deactivation, no removing own admin, last active admin protected, `CUSTOMER` always kept. Affected users get notifications for every decision.
- **User notifications API:** `apps/api/src/modules/reminders/` (Feature 4, Maisha) — `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` (own notifications only); the old `/api/v1/notifications` router was removed.
- **Web:** `/admin` (overview, listings + detail, providers, users + detail, notifications, activity) in `apps/web/app/admin/`; `/notifications` page; header Notifications link with unread count and the Admin mode switch (`app/components/auth-status.tsx`, styles in `app/auth.css`); `lib/admin-api.ts`; `lib/api.ts` now exports `apiRequest` and `apiEnvelope`.
- **Checks:** `pnpm typecheck` 3/3; `pnpm lint` 0 errors (6 existing `<img>` warnings); `pnpm --filter @rent-nest/api test` 106/106 (10 new admin + notification tests); `pnpm --filter @rent-nest/web build` passed with all `/admin` routes; live API: admin and notification routes return 401 without a valid session.
- **Open:** browser walkthrough as admin; no general audit table for non-listing admin actions (needs a team-agreed migration); no admin editing of listing content; no email/push delivery; deactivation does not ban in Clerk; mobile admin mode not planned yet.

## Feature 10 — Neighbourhood Insights (spec `docs/feature-spec/10-neighbourhood-insights.md`, 2026-12-13)
**Status:** Implemented (including clustering) on branch `feature/admin-dashboard` (uncommitted; the spec suggests its own branch, so move it before committing). API and listing card are tested or built; the map layer is built but **not tried in a browser**. No live Overpass call has been verified.
- **Phase 0 findings:** the working tree matched the "newer" snapshot (`locations/` module, `lib/ttl-cache.ts`, `lib/rate-limit.ts`, `createListingsRouter`). The web had no facility client, so the old ids (`healthcare`, `shopping`) were never sent by it; the alias table stays in the API for external callers.
- **API (`apps/api/src/neighbourhood/`):** `categories.ts` (the only place OSM tags live; 7 active categories plus `recreation` disabled; aliases; filters validated at module load), `travel.ts` (haversine, walking minutes at 80 m/min × 1.25), `overpass.ts` (`nwr` + `out center tags` query builders, parser, `InsightsProvider` interface, `OverpassProvider` with form POST, 2-at-a-time gate, one retry on 429/504, optional fallback URLs), `service.ts` (stale-capable cache, single flight, snapped bounds, caps and counts), `routes.ts`, `config.ts`. New `lib/stale-cache.ts`.
- **Endpoints:** `GET /api/v1/listings/:id/insights` (radius 500/1000/2000, categories; selects only `id`, `publicLatitude`, `publicLongitude`; `no_location` makes no Overpass call), `GET /api/v1/neighbourhood/categories` (cacheable 1 h), and `GET /api/v1/map/facilities` moved out of `locations/` and extended (new ids and aliases, ways/relations, span cap 0.1°, `originLat/originLng`, `truncated`, `stale`; `id` is now `<type>/<id>`). Rate limits 30/20/60 per minute. `.env.example` gained `OVERPASS_URL`, `OVERPASS_FALLBACK_URLS`, `OVERPASS_USER_AGENT`, `INSIGHTS_CACHE_TTL_MS`, `MAP_FACILITY_MAX_SPAN_DEG`. No schema or migration change.
- **Web:** `lib/neighbourhood.ts` (types, client, pure formatting and Bangla/English name helpers, copy constants); listing page card in `components/neighbourhood/` under "What it offers" (Suspense + skeleton, `revalidate: 3600`, chips with `aria-pressed`, 5 rows with "Show all", all states, OSM attribution link, "View on map"); map layer in `app/map/facilities/` (category toggles from the API, Hide all/Show all, zoom ≥ 14 gate, 500 ms debounce with abort, no refetch when toggling off, 1 km circle and distances from the selected listing, listing popup summary, `/map?listing=<id>` deep link, error/stale/429/truncated states that keep existing markers).
- **Checks run (2026-12-13):** API tests 121/121 (15 new in `neighbourhood.test.ts`: haversine, walking time, query builder, parser, aliases, cache/stale/single flight/eviction, bounds snapping, provider retry with stubbed `fetch`, route codes, privacy of response and `select`, rate limit); API `tsc --noEmit` OK; web `tsc --noEmit` OK; web eslint 0 errors (6 existing `<img>` warnings); `next build` passed. `pnpm` is not on PATH in this shell, so the tools were run directly via `npx`.
- **Not done / not verified:** one real Overpass request from this environment failed (no network access here), so live results are unchecked; no browser check of the listing card or map (toggles, zoom gate, circle, popups, deep link, mobile layout); the Bangla `locale` is a prop but nothing passes `bn` yet.
- **Decisions (2026-12-13, from the team):** use clustering; keep `recreation` off (seven categories); public `overpass-api.de` for development and first launch with a second public mirror in `OVERPASS_FALLBACK_URLS` (placeholder in `.env.example` is `overpass.openstreetmap.fr`, which answered with Dhaka data on 2026-12-13 when sent a User-Agent; check its current policy. `overpass.kumi.systems` and `overpass.private.coffee` were returning server-side database errors that day), self-host only if logs show frequent 429/timeouts or traffic grows; re-check the Overpass usage policy before launch.
- **Clustering (added 2026-12-13):** `react-leaflet-cluster@4.1.3` (peers: react-leaflet ^5, React ^19, @react-leaflet/core ^3 — all satisfied), plus direct pins `@react-leaflet/core@3.0.0`, `leaflet.markercluster@1.5.3` (needed for its CSS under pnpm) and `@types/leaflet.markercluster@1.5.6`. Facility markers sit in their own `MarkerClusterGroup` (clusters split at zoom 16), so listing markers are never clustered. Web typecheck, eslint (0 errors) and `next build` pass; cluster behaviour not seen in a browser.
- **Run check (2026-12-13):** API (`:4000`) and web (`:3000`) dev servers are running with the new code. From this machine the public Overpass servers do not work: `overpass-api.de` answers 200 with a "permanently banned" error body for this network's IP, and the `kumi.systems` and `private.coffee` mirrors returned runtime or server errors. Fix made: a 200 response with no `elements` array is now a failure (it used to look like "no places") and the next fallback URL is tried (API tests 121/121). Verified end to end against a local stub Overpass (`OVERPASS_URL=http://localhost:4200`, stub since stopped): `GET /listings/:id/insights` against Neon returned correct counts, distances and walking times (`food 1 @68 m`, `worship 1 @411 m`, `health 1 @622 m`); `/map/facilities` with an origin returned distances; the listing page server-rendered the Neighbourhood card with places, `~68 m`, `~2 min walk`, `aria-pressed` chips, the "View on map" link and the OSM attribution; `/map` returned 200. Without the stub, the live API returns 503 `INSIGHTS_UNAVAILABLE` here and the card shows its error state. **Action for the team:** test from a different network, or choose a working Overpass host (`OVERPASS_URL`) before relying on live data. The map UI (toggles, clusters, circle, popups) was still not driven in a browser.
- **Open:** Remove the alias table once all clients use new ids. The test plan's copy review and accessibility pass (Phase 5) still need a human run in a browser.

## Feature 11 — Role Dashboards, Host Mode and Landing (branch `features/ui-ux-redesign`, spec `docs/feature-spec/11-role-dashboards-and-landing.md`, 2026-12-13)
Status: **all nine phases implemented; two migrations written but NOT applied (waiting for your OK); not yet checked in a browser or with real sign-ins.**

**What was built**
- **Phase 0 (recon):** §3 matched the code. Every branch was already merged into `integration/all-features`; nothing to merge. Branch name follows the request (`features/ui-ux-redesign`), not the spec's `feature/role-dashboards`.
- **Phase 1 (shell):** i18n (`lib/i18n`, English typed source, Bangla must match, cookie `rn_lang`), Plus Jakarta Sans + Hind Siliguri, new header / phone sheet / footer (`components/shell`), `proxy.ts` with `clerkMiddleware()`, `/about`, admin frame without public header/footer.
- **Phase 2 (landing):** `/` is the landing page for signed-out visitors; signed-in visitors are redirected to the last-used mode's dashboard (`components/landing/mode-redirect.tsx`).
- **Phase 3 (customer dashboard):** `/dashboard` frame with overview cards (saved, unread, nearby, two "Coming soon"), tabs Explore / Saved / Bookings / Inbox / Profile. `/favourites` redirects (308) to `/dashboard/saved`.
- **Phase 4 (map panel):** `components/map/` (`BaseMap`, `RadiusCircle`, `UserDot`, price pins, `NearbyProvider`, `NearbyPanel`). 1 km circle, no location prompt on load, Dhaka fallback with notice, sticky on desktop, collapsible and lazily mounted on phones. `/map` uses the same pins and circle and accepts `?lat&lng`.
- **Phase 5 (host backend):** `provider_profiles` gets `hosting_types, bio, city, area, submitted_at, reviewed_at`; `GET/POST /api/v1/host/application` and `POST /api/v1/host/application/document/presign` (private `verification/<userId>/…` key); `hostStatus` on `/auth/bootstrap` and `/auth/me`; admin overview counts only submitted applications and adds `newUsers7d`; `GET /admin/providers/:id` returns a 5-minute signed document link.
- **Phase 6 (host web):** `/host/apply` (form, exact success message, pending, rejected with Re-apply), mode switching rules from §10, `/host` frame and guard, listings and venues moved to `/host/*` with 308 redirects from the old URLs, one shared list row and status badge set, long-term form on its own page, Coming-soon sections.
- **Phase 7 (admin):** `admin_audit_logs` table, one audit row per admin write inside the same transaction, `GET /api/v1/admin/audit` (read-only), new overview cards, Host applications table + detail, Admin team, Audit log page with filters, Coming-soon nav entries, brand confirm dialog replacing `window.confirm` on admin screens.
- **Phase 8 (fun fact):** `lib/fun-facts.ts` + card on both dashboards (one fact a day per area, "Another one").
- **Phase 9 (polish):** shared `Skeleton` / `EmptyState` / `ErrorState`, admin empty-queue line, docs (`roles-and-permissions.md` host flow, `database-design.md`).

**Migrations (created, not applied):** `20261213000000_host_application` and `20261213010000_admin_audit_log` in `apps/api/prisma/migrations`. SQL was generated with `prisma migrate diff` (no database needed) and is a pure add: six nullable/defaulted columns and one new table. Review, then run `pnpm --filter @rent-nest/api prisma:migrate:deploy`. Until then the host endpoints, `hostStatus` and admin actions fail against a database that lacks the columns.

**Checks run:** API `typecheck` clean; API tests 147/147 pass (new: host application, status derivation, audit rows per action, audit rollback, audit endpoint). Web `tsc --noEmit` clean, `eslint` 0 errors (9 `<img>` warnings, style only), `next build` passes, web unit tests 12/12 (`pnpm --filter @rent-nest/web test`, which borrows the API's `tsx` instead of adding a dependency). Production server smoke test: all new routes return 200 and the five old URLs return 308 to their new homes.

**Not checked:** anything in a real browser (layout at 375 px and 1280 px, header, map, sticky panel); signed-in flows with real Clerk sessions; the migrations against a database; document upload against real storage; screen-reader pass.

**Differences from the spec / decisions**
- `hosting_types` is a `text[]` with a default of an empty list (Prisma scalar list), not strictly nullable.
- `/host/experiences`, bookings, calendar and earnings are Coming-soon pages; the profile page shows the approved application.
- The admin route stays `/admin/activity` for the audit log (the spec names it too); `/admin/providers` redirects to `/admin/hosts`.
- `/admin/listings` now defaults to all statuses; "Listing approvals" is the same page filtered to review.
- Inner pages (listing detail, search filters, provider forms, admin tables) stay English, as the spec says.
- Open question 1 (API blocking draft listings before approval) is unchanged: only the web guards it. Question 2: the ID/photo is required.

## Git Progress
- **Fix (2026-12-13, uncommitted):** with a private bucket the media presenter signed every key, including `seed/…` and `external/…` covers whose real image is an external `fileUrl`, so those images broke. A stored `fileUrl` is now kept as is (bucket uploads store `null` in private mode). New test in `media-presenter.test.ts`; API tests 133/133. The local `apps/api/.env` had lost its storage and Gemini variables; the user re-added them and `storage:verify` passed.
- **Integration update (2026-12-13):** `integration/all-features` now also contains `origin/maisha/search-filters-favourites` (8 new commits, including `maisha/short-term-venue-listings` cover photos) and `origin/feature/admin-dashboard` (admin dashboard, notifications, neighbourhood insights). One code conflict: `provider-service.ts` (kept the shared media presenter plus the new cover-photo planner). Checks on the merged branch: API tests 132/132, API and web `tsc` OK, web eslint 0 errors (6 existing warnings), `next build` passed. Not run: browser checks of the merged app.
- **Integration (2026-12-13):** branch `integration/all-features` from `origin/main` (`b771e7c`) merges every remote branch: `maisha/search-filters-favourites` (includes `features/interactive-map` and `maisha/short-term-venue-listings`), `feature/labiba-ai-description` (includes `feature/labiba-media-upload`) and `feature/long-term-rental-listings` (superseded; current listing code kept, its outdated `listings.test.ts` dropped). `feature/short-term-booking-request` equals `main`. Conflict fixes: AI generator and signed media URLs layered onto the search/serializers refactor; `AuthServiceError` moved to DB-free `apps/api/src/auth/errors.ts`; AI assistant speech-support detection moved to `useSyncExternalStore` (lint). Checks on the merged branch: `pnpm typecheck` 3/3, `pnpm lint` 0 errors (6 existing `<img>` warnings), `pnpm --filter @rent-nest/api test` 94/94, `pnpm --filter @rent-nest/web build` passed. Not pushed; not merged to `main`. The tracker still holds both branches' "Current Goal"/"Completed" sections side by side and needs a manual tidy-up. Feature 08 mobile work is stashed (`stash@{0}`), not in this branch.
- **Integration fixes (2026-12-13, `integration/all-features`):** private-bucket media signing moved to shared `apps/api/src/listings/media-presenter.ts` and now used by favourites and provider short-term endpoints (they returned `fileUrl: null` with a private Tigris bucket); JSON `404 ROUTE_NOT_FOUND` for unknown routes; `POST /listings/generate-description` limited to 10/min per IP; storage messages say "media storage (Tigris or Cloudflare R2)"; `R2_PUBLIC_BASE_URL` empty in `.env.example`; mobile `Listing.media` type matches the API; `prisma/migrations/migration_lock.toml` added (no schema/migration SQL change). Checks: typecheck 3/3, lint 0 errors, API tests 96/96 (2 new in `media-presenter.test.ts`), live API: unknown route → 404 JSON, AI endpoint unauthenticated → 401. **Still open (teammates' areas, need specs):** no endpoint publishes listings (admin approval), long-term listings cannot be submitted for review, no provider onboarding/verification endpoint, bookings/payments/reviews/inquiries/notifications/admin APIs missing, no cleanup for unconfirmed uploads, signed media URLs expire after 1 h.
- Auth, web foundation and dashboard work is committed (`c4f6e2b`, `b771e7c`).
- Module 1 is committed on `maisha/short-term-venue-listings` (`18cf674 feat: add short-term venue and stay listings`) and pushed to `origin` (2026-12-12); not merged to `main`.
- Module 2 branch `maisha/search-filters-favourites` created from `18cf674` (2026-12-12); no Module 2 code yet.
- `maisha/search-filters-favourites`: tracker note commit, then a merge commit of `origin/features/interactive-map` (2026-12-12); not pushed.
- `maisha/search-filters-favourites`: Module 2 Steps 2–6 committed on top of the merge commit `1746031` (`feat: add unified search, filters and favourites`) and pushed to `origin` with the branch (2026-12-12); not merged to `main`.
- Feature 07 Tigris work is committed on `feature/labiba-media-upload` (`fde28aa`).
- Feature 08 changes are uncommitted on `feature/labiba-ai-description`; no commit was created.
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
- Short-term booking implementation and in-memory domain coverage are complete. Applying the migration and database-backed integration checks remain pending a non-production PostgreSQL/Clerk test environment.

### Feature 11 follow-up — dark mode and fixes (2026-12-13)
- **Dark mode:** header/mobile-sheet/admin-bar toggle (`components/shell/theme-toggle.tsx`), cookie `rn_theme`, head script avoids flash, falls back to `prefers-color-scheme`. Uses only the 8 brand colours (Charcoal page, Forest surfaces, Ivory text, Sage accent) via CSS variables in `app/theme.css`.
- **Colour tokens:** hard-coded line/error/tint colours across CSS replaced with `--line`, `--danger`, `--tint-bad`, `--tint-good`, `--ink`, `--paper`.
- **Branding text:** headings/logo/label chips now use theme tokens (sage in dark); listing cover label chip contrast fixed; footer columns layout fixed.
- **Saved places / Unread notifications "Something went wrong":** root cause is the two Feature 11 migrations (`20261213000000_host_application`, `20261213010000_admin_audit_log`) not yet applied to the database; the API selects `providerProfile.submittedAt`. **BLOCKED on user approval to run `prisma migrate deploy`.**
- Checks: web `tsc` clean, `eslint` 0 errors (9 pre-existing img warnings), web tests 12/12.
- **Landing (signed-out):** sign-in/get-started panel and a map preview (`components/landing/landing-map*.tsx`) now sit in the hero's right column; on mobile they come first, so sign-in and the map show without scrolling. i18n keys `landing.*` added (EN/BN).
- Migrations still **not applied** (auto-mode classifier denied `prisma migrate deploy`); user must run `cd apps/api && npx prisma migrate deploy`.
- **"Set on map" for long-term listings:** `components/host/location-picker*.tsx` under the Exact longitude field; opens at the user's location (falls back to existing coords or Dhaka), pan under a fixed pin, "Use this location" fills latitude/longitude. Not yet committed; verified with `tsc` + `eslint` only, not in a browser.

- 2026-12-20: rebuilt the `rent-nest-api` Docker image (it was running pre-merge code) and restarted the web dev server on a clean `.next`. All merged API routes respond and web pages return 200. `/api/v1/matching` returns 503 until `COHERE_API_KEY` is set in `apps/api/.env`.

- 2026-12-20: notifications consolidated on Maisha's Feature 4 module. `/api/notifications` now also has `POST /read-all`; the duplicate `/api/v1/notifications` router was removed and the web header, bell, `/notifications` page and dashboard card all use `feature4Api`. The shared data layer `modules/notifications/service.ts` stays (admin broadcasts and reminders write to the same table).

- 2026-12-20: integration re-synced with the newest teammate pushes: `feature/labiba-provider-analytics` (provider analytics reports, `/api/v1/admin/analytics`), `maisha/notifications-calendar-reminders` (CORS Idempotency-Key header) and `feature/ai-property-matching`. The latter also carried Cosmic-ThunderBoT's admin-operations work; it is now integrated (see next entry). Only its Gemini review-moderation update was kept (`modules/reviews/gemini-audit.ts`, `core/gemini-config.ts`, failed-audit list in the moderation queue). Checks: API tsc + 267/267 tests, web tsc + 39/39 tests + lint 0 errors, mobile tsc, all 101 API routes and 58 web pages respond without a 5xx. Not run: `next build` (dev server was using `.next`) and signed-in flows.

- 2026-12-20: admin operations integrated into the existing admin dashboard instead of replacing it. API: `modules/admin-operations` (bookings & payments, review reports/cancellations, amenities/taxonomy, listing content moderation, service settings) mounted after the main admin router; its own `/overview` was dropped in favour of the existing overview. Web: `features/admin-operations` (CSS classes prefixed `aops-` to avoid clashing with `features/admin`), pages `/admin/bookings`, `/categories`, `/content`, `/settings`, plus `/admin/disputes` (review reports; `/admin/reports` stays the provider analytics report). The "soon" placeholders are gone. Checks: API tsc + 269/269 tests, web tsc + 39/39 tests + lint 0 errors; the five read endpoints' queries were run against the real database schema; all admin pages return 200. Not run: signed-in admin clicks (approve/reject listing, resolve report, add/delete amenity).
