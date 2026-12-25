# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

> Finished entries are in [`progress/archive.md`](progress/archive.md). The older open sections at the bottom have not been re-checked and some items are already done.

**Still open from recent entries:** signed-in booking, host check-in and review in a browser; Bangla layout on the Experiences screens; the SSLCommerz payment notice (IPN), which cannot reach localhost.

## Explore: "Search this area" — 2026-12-26 (branch `feature/new-look`, not committed)

- Lists only what is inside the map on screen (on a phone, the part above the list), keeping the filters. A phone raises the list; a computer leaves the full map if open and shows the list from the top.
- The results say how many places there are, with "Show all places" to go back. An empty area says so and suggests zooming out. A failed search now shows an error.
- A map resize no longer counts as a move, so the button does not appear by itself.
- At most 50 places per search, the API's limit.
- Checks: type check, lint 0 errors and 20 warnings, `format:check`, API tests 355/355, web tests 73/73, forced build. Headless Chrome on a local database at 390 and 1360 wide. Not checked on a real phone.

## Live site: neighbourhood insight and dashboards — 2026-12-26 (branch `feature/new-look`, not committed)

- The API is on Render (`rent-nest-soga.onrender.com`), not Railway; the website is `rent-nest-teal.vercel.app`.
- Insight fails there with 503 in under half a second. Likely cause (Render's settings and logs not seen): `overpass-api.de` answers 406 to a blank or sample User-Agent, and there was no second server.
- Fixed in code: blank variables count as unset, and `overpass.openstreetmap.fr` is the default fallback. Needs deploying, then checking on the live site.
- Host and admin dashboards: **cause not found**. With the database forced read-only, all 19 migrations are applied and every dashboard lookup works for the 10 verified hosts and the admin views; the live API uses this database. Needs the on-screen error or Render's log lines.
- Checks: type check, lint 0 errors and 20 warnings, `format:check`, API tests 355/355, forced build of both apps. The fixed lookup was run against the real map servers.

## Logo, landing pages, full-screen map and QR check-in — 2026-12-26 (branch `feature/new-look`, not committed)

- The logo opens Explore everywhere, the admin menu included. After sign-in, sign-up or a signed-in visit to `/`, `/signed-in` sends admins to `/admin` and everyone else to Explore. Approved hosts have "Host dashboard" in the account menu.
- Explore: tapping the map opens it over the whole window on a computer ("Back to list" or Escape returns); on a phone or tablet it lowers the list, which pulls back up.
- A paid ticket shows its code as a QR code. Hosts check in on Today, `/host/bookings` and the sessions page by camera (`jsqr`) or by typing. QR drawing uses `qrcode-generator`.
- Check-in needs that host, a paid confirmed booking, the right time and an unused code. Experiences open one hour early. Stays and venues open at the start time, so an early check-in cannot take away a cancellation refund.
- Stays and venues now get a ticket code on payment, with no commission. One paid for earlier gets its code when the guest opens the booking (that writes to the booking). No migration.
- Not changed, waiting for a decision: stays and venues still complete by themselves at their end without a check-in, and an experience guest's "Yes, all good" still releases the host's money without one.
- Checks: type check, lint 0 errors and 20 warnings, `format:check`, API tests 354/354, web tests 71/71, forced build of both apps. In headless Chrome on a local database: the three sign-ins (admin and guest through Clerk's form), a camera scan from a fake video of the QR code, typed codes (used, too early, unpaid), and the map at 1360 and 390 wide.
- Not checked: a real phone, a real camera, Safari, the new Bangla wording on screen. The camera needs `https` or `localhost`.

## New look: dashboards, Explore buttons and listing pages — 2026-12-26 (branch `feature/new-look`, committed as `1375b88`)

- Host: `/host` is now Today, built to the design (next session with check-in, requests to answer, month's earnings, new messages), with the side menu Today, Listings, Calendar, Inbox, Earnings on every host page.
- Admin: new side menu in seven groups and a "waiting for you" table; the old figures are under "All figures". The listing hint comes from fixed rules (`admin.listing-checks.ts`), not AI. API (additive): admin listing rows carry `check`.
- Guest `/dashboard`: no design exists, so it follows the new Explore. The old dashboard parts are deleted.
- Explore on a computer has a filter button (price, distance, travel) and the map layers and recentre buttons.
- Listing pages (experience, home, stay) rebuilt in `features/listing-page/` to the design; booking, visit, inquiry, message, report and review tools are kept. Experience booking now uses day chips, time rows and a seat stepper.
- Differences from the design: check-in asks for the guest's ticket code; no "Undo" after accept or decline; no host name on homes and stays (the API does not send it); floor has no total and furniture is yes or no; stays keep the month calendar; the map is OpenStreetMap; the admin phone view and the stay page have no design.
- Checks: type check, lint 0 errors and 20 warnings (3 new, plain `<img>` in the listing photos), `format:check`, API tests 352/352, web tests 70/70, forced build of both apps. Browser screenshots beside the designs on a local database; seats were held and the contact sheet opened in a browser.
- Not checked: a real phone, Safari, clicking Accept, Decline, Check in, Approve and Reject, sending a visit request or message from the new page, the AI reply draft (no local Gemini key).
- Next: booking, checkout and bookings pages; inbox and chat; saved, profile and help; sign-in; the other host and admin pages; reviews and the home inquiry form still use the old inner styling.

## New look, part 1: shared styles and Explore — 2026-12-25 (branch `feature/new-look`, not committed)

- The numbered style files and `theme.css` are replaced by `shared/styles/` and shared parts in `shared/ui/` (button, input, chips, tabs, dialog, sheet, states, glass, painted). The animated backdrop and reveal and icon animations are gone.
- New navigation: phone bottom bar (customer and host), computer header with search, Become a host or the Customer and Host switch, account menu; Saved is inside Profile.
- Explore (`/listings`, `features/explore/`) is rebuilt to the design pictures at 390 and 1360 wide: map with a pull-up panel on a phone, list and map on a computer, filters, travel time (homes to rent only), Bangla and dark. "Ask AI" opens the chatbot.
- API (additive): search results carry `rating` and `nextSessionAt`, and search accepts `day=YYYY-MM-DD` for experiences. No migration.
- Differences still open: the map uses OpenStreetMap artwork, not the drawn map; "Safety and refunds" is not in the account menu until that page exists; the computer view has no filter or map-layer buttons (the design has none); phone filters keep a collapsed "More filters".
- Checks: type check, lint 0 errors and 17 warnings, API tests 348/348, web tests 61/61, `format:check`, web build. Browser screenshots beside the design on a local database with sample photos and ratings.
- Not checked: a real phone, Safari, real travel times (no `GOOGLE_MAPS_API_KEY`; screenshots use the design's numbers), chatbot replies.
- Next: every other page, one at a time, against its design picture (listing pages first).

## Workflow gaps (prompt 06) — 2026-12-25 (branch `fix/workflow-gaps`)
- **Part 1 done and committed** (no database change): items 4, 5, 8, 12, 13, 14, 15, 16 and 17. Home details and a no-visiting-hours message on long-term pages; real cancelled bookings in admin; notifications open their subject; map and commute matching are now part of search (`/map` and `/matching` redirect); host menu on `/provider/*`; real dashboard numbers (the listing views card is removed, views are not tracked); our own confirm box.
- **Parts 2 and 3 done, not committed:** items 1, 2, 3, 6, 9, 10 and 11. Migration `20261227000000_listing_upkeep_and_trust` (adds only) is applied to local Postgres and, at the owner's request, to the main database on 2026-12-25 (up to date, no drift). Every home's 30 days start from that day.
- Decisions: home reviews follow a completed visit; the "Verified host" badge needs a separate admin "ID checked" tick (nobody has it yet); every home's 30 days start on the day of the migration; only a new price, address or photos wait for approval; old duplicate inquiries stay.
- Limits: a title or description can still contain an address; hiding a listing does not cancel its bookings; an experience guest who did not attend can still confirm "went well" and then review.
- Parts 2 and 3 checks: type check, API tests 347/347, web tests 48/48, lint 0 errors and 17 warnings (one new plain `<img>` in the admin change panel), `format:check`, both builds, no schema drift; the new flows passed against local Postgres; headless browser check of the listing page at 390 px and the host and admin screens at 1280 px. Not checked: Bangla screens, a real phone, photo upload and removal on a live home (no storage locally), emails.
- Commute search needs `GOOGLE_MAPS_API_KEY` in `apps/api/.env`; it is not set, so the page says so and the travel-time results are untested.
- Checks: type check, API tests 343/343, web tests 48/48, lint 0 errors and 16 warnings, `format:check`, both builds. Browser checks at 1280 and 390 px on a local database. Not checked: Bangla screens, the admin and host confirm boxes by clicking, commute results, a real phone.

## Booking emails — 2026-12-25 (branch `feature/payments`, not committed)
- Request, acceptance and payment emails now go to guest and host, through the Resend mailer in `modules/notifications`. Added: the host's email on acceptance, and both payment emails for experiences.
- **None are delivered yet:** `RESEND_FROM_EMAIL` is not set, so Resend's test sender is used and refuses everyone except the Resend account owner (403). Needs a domain verified in Resend, then that setting in `apps/api/.env`.
- Checks: type checks, API tests 340/340, lint 0 errors and 16 warnings, `format:check`, API build; local payment, seat, booking and stay scripts passed.

## Local setup moved to the main database — 2026-12-25
- `apps/api/.env` now points its three database addresses at the main database, at the owner's request. Test-database values are kept in the ignored `apps/api/.env.test-db.backup`; copy it back over `.env` to return.
- Applied `20261226000000_payments_for_stays` there (adds columns only). No data was added or changed by hand.
- The local API now works on real shared data and can send real email. Do not run the verify scripts or try things out with other people's accounts.

## Fix: endless request loop on a held booking — 2026-12-25 (branch `feature/payments`, not committed)
- Reported: a signed-in guest could not leave the bookings page. `useT()` returned a new `t` on every render, so the payment hold on `/bookings/<id>` fetched the payment options about 100 times a second. The fault is older than this branch; payments for stays and venues made more bookings reach that page. Fixed in `shared/i18n/provider.tsx`, with `provider.test.ts`.
- Not proven to be the whole cause: in a test browser, links still opened, only slowly. The dev server also took up to 61 seconds to compile a page the first time, while the page loader gives up after 4 seconds. Waiting on the reporter to confirm.
- Still open: under a heavily loaded machine the background booking job timed out once (Prisma `P2028`, the stay-hold transaction in `bookings.service.ts`).
- Checks: type checks, web tests 42/42, lint 0 errors and 16 warnings, `format:check`, web build.

## Test payments for stays and venues — 2026-12-25 (branch `feature/payments`, not committed)
- One payments module for experiences, stays and venues; each section only checks and confirms its own bookings. Details: [`features/payments.md`](features/payments.md).
- Accepted requests wait for payment (24 hours or until the start); instant booking goes straight to a 10-minute hold; the host can cancel a stay; admin Refunds list; earnings show paid, upcoming and refunded.
- Changed rule, experiences included: a guest cancelling within 24 hours now gets 75% back (was 80%), as the owner decided.
- Database: migration `20261226000000_payments_for_stays`, run on local Postgres, and on 2026-12-25, with the owner's approval, on the `test-experiences` database in `apps/api/.env`. Also run on the main database on 2026-12-25 (see below). This branch's API does not work without it.
- Checks: type checks, API tests 339/339, web tests 41/41, lint 0 errors and 16 warnings, `format:check`, both builds. Local verify scripts all passed (stay payments 14, experience payments 15).
- Not checked: signed-in screens in a browser, Bangla layout, the real SSLCommerz sandbox.
- Remaining: owner's decisions on payouts and commission for stays and venues; click-through; commit.

## Chat between guests and hosts — 2026-12-25 (branch `chore/tidy`, not committed)
- One chat for all listing types (`modules/messages`, `features/messages`), with contact hiding, rule-based misconduct flags, report and block, limits, automatic messages, unread email, host tools and an admin "Chat safety" page. Details: [`features/chat.md`](features/chat.md).
- Database: migration `20261225000000_chat` extends `inquiry_messages` and attaches old messages to conversations; tried on local Postgres with old-style rows. Run on the `test-experiences` branch in `apps/api/.env` on 2026-12-25 with the owner's approval; other databases still need `prisma migrate deploy`.
- Phone bottom bar is now Explore, Bookings, Map, Inbox, Profile; Saved is reached from Profile. New library: `sharp`.
- Checks: type checks, API tests 336/336, web tests 41/41, lint 0 errors and 16 warnings (3 new, `<img>`), `format:check`, both builds. Verify scripts on local Postgres: chat 17, others 50, all passed.
- Not checked: signed-in screens in a browser, Bangla layout, real Gemini, Resend and photo upload.
- Remaining: click through both sides, commit.
- Test data on the test branch (2026-12-25): a verified test host with one published experience and a session on 28 Dec. The guest booking and sample chat wait for the guest account to sign up.
- Old database (`ep-dark-boat`, in `apps/api/.env.backup`), 2026-12-25, approved by the owner: applied the 7 migrations from `20261222000000` to `20261225000000_chat`, then added the sample host, 7 sample experiences, the test boat ride with its 28 Dec session and one 3-message chat. Existing rows verified unchanged; no emails. A data copy from before is in `../rent-nest-old-db-backup-2026-12-25/` (personal data, never commit). `main` does not know these tables: until the newer work is merged, do not run `main` against that database.

## Cleanup Step 4: the guide — 2026-12-25 (branch `chore/tidy`, not committed)
- Added `docs/FEATURES.md`, linked from the README. Merged the two structure documents into `docs/project-structure.md`. Spec files renamed to `NN-lower-case.md`; finished entries moved to `docs/progress/archive.md`.
- Added `apps/web/.env.example` (names only) and corrected the README line about tests.
- Checks: 350 paths and 179 names in the guide exist; its 14 test commands pass.
- Remaining: each member checks their own section. Paths change if Step 3 is done for the other members, so update the guide then.

## Cleanup Step 3: separate and simplify — 2026-12-25 (branch `chore/tidy`, not committed)
- Shared part (staged): listing API split into `listings`, `long-term`, `media`, `ai-description`, `price-coach` and `search`, all still mounted on `/api/v1/listings`; web listing calls moved to each feature's `<feature>.api.ts`; search and listing page parts moved into components.
- Kazi's part (unstaged): map, neighbourhood, availability, agreements, payments, chatbot and the site header split into smaller files and hooks. Strict ID check is `isStrictUuid` in `core/uuid.ts`.
- Fixed `scripts/verify-experiences.mts`, which the shared split had broken. The type check does not cover `scripts/`, so run the verify scripts after moving service code.
- Checks: type checks, API tests 320/320, web tests 41/41, lint 0 errors and 13 warnings, `format:check`, both builds, 146 routes unchanged. Five verify scripts on local Postgres: 50 checks passed. Public pages match the Step 2 screenshots at 1280px and 390px.
- Not checked: signed-in, host and admin screens; sending a chat message, header menus and map search box; live Gemini, R2 and email; a real sandbox payment.
- Remaining: commit and merge; the other members' Step 3 parts; Step 4.

## Cleanup Step 2: move and rename — 2026-12-25 (branch `chore/tidy`, commit `aee9fc6`)
- One folder per feature in the API and web app; API files are named `<feature>.<role>.ts`. New `@/*` alias in the web app.
- Shared errors are in `core/errors.ts`, Gemini helpers in `core/gemini.ts`, the sign-in guard in `auth/auth.require-user.ts`. Admin operations is one file per screen.
- `reminders` moved into `notifications`; its Prisma models into `notifications.prisma` (`prisma migrate diff`: no difference). Kept only the `prisma-cli` and `prisma-client-api` skills.
- Checks: type checks, API tests 320/320, web tests 41/41, lint 0 errors and 13 warnings, `format:check`, both builds. API routes (146) and pages unchanged.
- Not checked: signed-in, host and admin screens.
- Remaining: commit and merge; Step 4 updates the older structure documents, which still show old paths.

## Source formatted with Prettier — 2026-12-25 (branch `chore/format-only`, not pushed)
- Cleanup Step 1, format only. Added Prettier 3.10.3 (width 100), `.prettierignore` and the `format` / `format:check` scripts.
- `3d48caf` formats `apps/**` and nothing else; `1b55c4b` moves 10 lint comments back beside their lines.
- Checks: API and web type checks, API tests 320/320, web tests 41/41, lint 0 errors and 13 warnings, `format:check`, both builds. Same results as before formatting.
- Compiled output matches apart from quoting and how JSX text is split. Public pages looked the same at 1280px and 390px; signed-in screens were not checked.
- Remaining: push and merge without squashing, after the two earlier branches; then add the formatting commit's hash to `.git-blame-ignore-revs`. Step 2 not started.

## Removed the unused mobile app — 2026-12-25 (branch `chore/remove-mobile-app`, not pushed)
- Deleted `apps/mobile` (35 files), its packages, the `.expo` ignore lines and the `packages/*` workspace line. API and web package versions are unchanged.
- Updated the documents that described it. Older dated entries are left as written.
- No feature existed only in the mobile app. The website's phone layout was not touched.
- Last commit that contains the app: `794bb02`.
- Checks: API and web type checks, API tests 320/320, web tests 41/41, lint 0 errors and 13 warnings, both builds.
- Remaining: push and open the pull request after `feature/experiences`; confirm the course feature title with the team.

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
- Created `docs/feature-spec/06-short-term-booking.md`, distinguishing repository facts from booking policy decisions and recording the approved implementation scope.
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
- Booking policy and API contract are recorded in `docs/feature-spec/06-short-term-booking.md`.
- Exclusive inventory uses a PostgreSQL exclusion constraint for pending-provider and confirmed bookings; online payment is not part of this implementation.
- Reviews are limited to completed short-term bookings, one per booking. Public ratings include only published, visible, non-deleted reviews.
- Reviews publish when Gemini returns a clean result; flagged or failed/unavailable audits are logged and held for manual administrator review. Administrator decisions are persisted separately from AI flags.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- Database-backed authorization, notification, migration, and concurrency checks require a non-production PostgreSQL database and Clerk test accounts.
- Database-backed review authorization/moderation checks and live Gemini audit verification require a non-production PostgreSQL database, Clerk test sessions and a Gemini test key.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- Inquiry/visit end-to-end and database concurrency tests need a non-production PostgreSQL database and Clerk test session.

