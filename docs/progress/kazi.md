# Progress — Kazi Abiduzzaman

**Assigned features:** 11 (role dashboards), 12 (UI/UX design system)
**Current branch:** `feature/12-ui-ux-design-system` (not committed)

## Full project health check — 2026-12-20
- API, web and mobile typechecks passed; API tests 282/282 and web tests 39/39 passed. API build passed.
- Prisma schema is valid and all 10 migrations are applied. Local web/API smoke checks returned HTTP 200; API reported the database connected.
- Root lint passed with 0 errors and 13 warnings in unchanged web files. API/mobile have no lint tasks; mobile has no test script.
- Next.js production build was skipped because the active dev server is using the shared `.next` directory. Existing worktree changes were preserved.

## Local run — 2026-12-20
- Installed workspace dependencies with `pnpm.cmd install` and generated the Prisma client.
- Started API on `http://localhost:4000` and web on `http://localhost:3000`. API env file is currently at `apps/api/src/.env`; launch API from `apps/api` with `DOTENV_CONFIG_PATH=src/.env` (PowerShell: `$env:DOTENV_CONFIG_PATH='src/.env'`). Web has no env file; used the existing API Clerk values for this local process and `NEXT_PUBLIC_API_URL=http://localhost:4000`.
- Verified web HTTP 200 and API `/health/ready` reports database connected.
- Added a VS Code `Run Rent & Nest Web and API` background task; verified `/`, `/sign-in`, `/health`, and `/health/ready` returned HTTP 200 with the database connected.

## Admin integration — 2026-12-20
- Reused the existing Clerk/PostgreSQL ADMIN checks, user role controls, admin audit table, listings, bookings/payments, review reports, listing moderation, taxonomy, and review AI audit flow.
- Changed review moderation failures and missing Gemini configuration to hold reviews for manual review; they no longer publish on AI failure. Admin review decisions now use conditional updates and write append-only audit entries. Review report decisions, listing decisions in the CMS endpoint, and amenity create/delete now also write audit entries transactionally.
- Replaced the overview's placeholder report and booking cards with database counts for users, owners, tenants, listings, bookings, payments, open reports/cancellations, and reviews awaiting moderation. Added the new audit actions/targets to the existing audit filters and confirmations for review/report decisions.
- Checks: API and web typecheck passed; API tests 269/269, web tests 39/39; web lint completed with 0 errors and 13 warnings in existing files; production API/web build passed after allowing Next.js to fetch its existing Google Fonts.
- Still limited by existing data model: property types are a Prisma enum, locations are values on listings, no standalone dispute case/evidence model exists, and settings are read-only service/policy status. These requested management workflows still need product/schema decisions before safe implementation; booking/payment lists also remain read-only and capped at 200 records.

## Customer review follow-up — 2026-12-20
- Added a dashboard My Reviews entry and status totals, property cover images, public review sorting, categorized reporting, and visible eligibility lookup errors. Reused the existing review models, eligibility rules, media presenter, Gemini audit and admin moderation workflow. No schema migration was needed.
- Checks: API typecheck/build and 270/270 tests passed; web typecheck, 39/39 tests and targeted ESLint passed. The web production build and live authenticated database/Gemini flows were not run because the existing local Next dev server is using `.next` and these flows require configured credentials.

## Host ID/photo upload diagnosis — 2026-12-20
- Confirmed `r2Storage.isConfigured()` is false when the API loads the documented `src/.env` path. The file lacks the required storage configuration, so the presign endpoint cannot issue an upload URL and returns `503 STORAGE_NOT_CONFIGURED`.
- Blocked on adding valid storage credentials privately and restarting the API; no credentials were requested or written.

## Host application optional ID/photo — 2026-12-20
- Kept ID/photo upload available but optional in the host application; no-file submissions now pass API validation, and re-applications preserve an existing document unless replaced. Updated the English/Bangla labels and host application spec. The nullable Prisma field requires no migration.
- Added regression tests for no-document submissions and re-application preservation. API typecheck and 272/272 API tests passed; web typecheck, 39/39 web tests, and changed-file ESLint passed. Optional submission does not depend on storage configuration; uploading/replacing a document still requires configured storage credentials.

## AI Rent Price Coach — Claude provider
- Switched the coach explanation from Gemini to Anthropic Claude's Messages API; other Gemini-powered features remain unchanged. The API requires an active verified provider, compares only other providers' active published BDT asking prices, and returns a calculated range only when at least three comparable listings exist. Hosts must explicitly choose whether to use the typical median.
- Added focused API regression tests and a feature specification. No schema migration or dependency was needed.
- Verified API typecheck, all 282 API tests, focused coach tests (10/10), and `git diff --check`; API health remained ready with the database connected. `ANTHROPIC_API_KEY` is not configured locally, so the live Claude call and authenticated coach flow are unverified. Add the key privately to `apps/api/src/.env` and restart the API before using the explanation feature.

## Completed
- 2026-12-19 — Wrote `docs/feature-spec/12-ui-ux-design-system.md`: research (Apple Liquid Glass/HIG, Baymard map split view, WCAG/Chrome reduced-transparency, Laws of UX), glass rules, card/tile system, map-first dashboard layout, motion tokens, no-overflow contract, a11y fallbacks, phased plan and acceptance checklist.

- 2026-12-19 — Implemented spec 12 (CSS-first): tokens, glass utility, ambient background, glass header/footer/popovers, white cards with clamp/aspect-ratio no-overflow rules, stat/category tiles, sticky glass-overlaid map tile with Expand, phone glass tab bar, page-in/hover/press motion, reduced-motion and reduced-transparency fallbacks. Files: `app/tokens.css`, `app/styles/`, `app/layout.tsx`, `shared/ui/ambient-background.tsx`, `shared/shell/bottom-tabs.tsx`, `shared/shell/site-chrome.tsx`, `features/map/components/{nearby-panel,base-map}.tsx`, `shared/i18n/{en,bn}.ts`. Checks: `tsc` clean, `eslint` 0 errors (10 pre-existing warnings), web tests 12/12, `next build` passed; landing page screenshotted in headless Chrome.

- 2026-12-19 — Component library pass: `shared/ui/{icons,brand,surfaces}` (Icon set, Logo, Card, SectionCard, StatTile, ActionTile, IconBadge, painted tints); split dashboard and listing card into focused files; logo/icons applied to header, footer, tab bar, map and landing. Checks: `tsc` clean, `eslint` 0 errors (10 pre-existing warnings), web tests 12/12, `next build` passed; preview screenshots in light and dark.

- 2026-12-19 — Motion and map-band pass: map card now sits mid-page on all sizes with smooth Hide/Show and Expand/Shrink; per-icon task animations (`app/icon-motion.css`); sliding nav pills (`shared/ui/motion/use-sliding-indicator.ts`); count-up (`count-up.tsx`); route fade (`app/template.tsx`); scroll-driven reveals. Checks: `tsc` clean, `eslint` 0 errors, web tests 12/12, `next build` passed; map hide/show/expand and icon animation names verified in headless Chrome on a throwaway preview page (deleted).

- 2026-12-19 — Third pass: researched and documented placement logic (spec §19); new landing hero with accessible featured-places slideshow, search tile and category chips; animated logo and in-view reveals (`motion-observer.tsx`); slower glass reflection; dashboard overview reordered (search, tiles, map, categories, listings); phone search compacted; fixed `scrollIntoView` page jump in the sliding indicator. Checks: `tsc` clean, `eslint` 0 errors (11 warnings, 1 new `<img>` in the hero), web tests 12/12, `next build` passed; landing and a dashboard-structure preview screenshotted at 1440 px and 390 px and the slideshow Next/Pause behaviour exercised in headless Chrome.

- 2026-12-19 — Fourth pass: desktop side panel for signed-in dashboards (`features/dashboard/components/dash-sidebar.{tsx,css}`, `use-sidebar-state.ts`; collapsible icon rail, grouped links, unread badge, primary action card; ≥1024 px only); hydro-painting on selected cards (`shared/ui/surfaces/hydro.css`); more defined abstract backdrop (`ambient-background.tsx`, `--art-*` tokens); spec §20. No new hues (palette rule); more tones/tints only. Verified in headless Chrome on a throwaway preview page (deleted): sidebar expanded and collapsed, hydro swirls, backdrop at 1440 px.

- 2026-12-19 — Fifth pass: clear (no blur) and frost (blur) glass variants plus translucent hydro-painting on many more cards (`shared/ui/surfaces/glass.css`); side panel auto-expands on hover/focus over the page; housing-themed animated backdrop (skyline, lit windows, pins, route, houses, key, leaves); spec §21. Verified in headless Chrome on a throwaway preview page (deleted): hover expand, collapsed rail, glass and hydro, landing backdrop.

- 2026-12-19 — Fix: hover-expanded side panel rendered under the map (Leaflet panes use z-index up to 1000). `.dash-body` is now its own stacking context and `.dash-side` has z-index 40 (`dash-sidebar.css`). `tsc` clean; not re-screenshotted.

- 2026-12-19 — Sixth pass: split the 400-line `design.css` into `app/styles/` (index + 14 layer files + pages.css); extracted state/helpers from four large components; rolled glass, hydro, painted panels and reveal motion to all page panels, admin, About, sign-in, footer and the `/map` explore page (`map-explore.css`); softer dark mode (`--dark-surface`); fixed the hover-expanded sidebar covering map and hero dark-mode colours. Spec §22.

- 2026-12-19 — Seventh pass: brand loading scene (animated logo + hydro-painted marbling, glass card, progress bar) on first load and every page navigation, content revealed after it lifts (`shared/ui/brand/{brand-loader,page-loader}`, spec §23). Viewed in headless Chrome on first load and on a link click; dark-mode loader not screenshotted.

- 2026-12-19 — Test and portability pass: browser sweep of `/`, `/listings`, `/map`, `/about`, `/sign-in`, `/sign-up` at 1440/820/390 px (no page-level horizontal overflow; loader clears on load and on link clicks); loader navigation timeout reduced to 4 s; wrote `docs/ui-ux-playbook.md` (portable recipe + master prompt to recreate this UI/UX in another project).

- 2026-12-19 — Fix: after logging out, clicking Sign in bounced back to the previous page. Sign-out now does a full page load of `/` (`shared/shell/sign-out-button.tsx`, used by `site-header.tsx`) so cached signed-in pages and the old session snapshot are dropped. `tsc` and `eslint` clean; not reproduced with a real Clerk session here.

- 2026-12-19 — Dark mode recoloured: deep ink page (`--dark-page`), Charcoal+Sage-whisper surfaces (`--dark-surface`), green only in accents; backdrop shapes/blobs now faint sage/sand; fixed dark badge/admin-pill contrast. Viewed landing and listings in dark at 1440 px. Files: `app/theme.css`, `app/styles/{tokens,02-ambient-blobs,pages}.css`, `shared/ui/surfaces/surfaces.css`. Playbook §3.2 updated.

- 2026-12-19 — Feature 13 (Availability, time-slot and calendar engine) built on `feature/13-availability-time-slot-engine`, spec `docs/feature-spec/13-availability-time-slot-engine.md`. API: `apps/api/src/modules/availability/` (engine, calendar/slot endpoints, host hours and blocks, agenda, `.ics`), booking/visit checks now use the engine. Web: `apps/web/features/availability/` (month calendar, slot picker, booking panel, host calendar + weekly hours editor + block dialog, visit slot field, Add to calendar). No DB migration. Fixed two existing bugs found against a real DB: a lost booking race surfaced as a raw Prisma error (now 409 via `bookings/conflict.ts`), and visit requests always failed (`$queryRaw` on a void lock call; now `$executeRaw`). Checks run: API `tsc` clean, 187/187 tests; web `tsc` clean, 23/23 tests, eslint clean on availability files; real-Postgres scenario 36/36 (local throwaway DB, never Neon); browser check of the signed-out booking panel (desktop and 390 px, keyboard nav). NOT verified: signed-in host screens (weekly hours editor, block dialog, host calendar), Bangla/dark mode on the new screens, 320 px width, Add-to-calendar in booking detail (need a Clerk session).
- 2026-12-19 — Feature 14 ([AI] Rental agreement analyzer) built on `feature/14-ai-agreement-analyzer`, spec `docs/feature-spec/14-ai-rental-agreement-analyzer.md`. API `POST /api/v1/agreements/analyze` (`apps/api/src/modules/agreements/`): magic-byte file checks, Gemini with inline PDF/images, strict validation of model output, verbatim-quote verification, server-computed overall risk, deterministic listing comparison, rule-of-thumb checks (`thresholds.ts`), 20/user/24h quota via `ai_activity_logs` (metadata only; no document text stored or logged), route-specific 16 MB parser. Web: `/dashboard/agreements` (`apps/web/features/agreements/`), dashboard tab "Agreement check", link on long-term listing pages, EN/BN. No migration. Checks run: API `tsc` clean; agreements tests 16/16 (14 unit/service + 2 route); web `tsc` clean, web tests 15/15, eslint clean on the new files. Live Gemini run (gemini-3.5-flash-lite, synthetic agreement with an injected "ignore previous instructions" line): analysis succeeded, injection ignored, 5 risks all quote-verified, listing comparison correct. NOT verified: the web UI in a browser (needs a Clerk session), Bangla output quality, print layout, 320 px, scanned PDF/image upload against live Gemini. `next build` not run (another build lock was held by the user's dev server).

- 2026-12-19 — Performance: lighter blur, scroll-pause of backdrop animation, `perf-lite` mode for weak devices (`app/styles/15-performance.css`); loader no longer waits for all images (first load min 0.6 s, max wait 2.2 s; navigation min 0.25 s). Measured production build: `/about` and `/map` TTFB about 15 ms, `/listings` about 190 ms, `/` about 190 ms warm (first request about 1.1 s while it fetches listings from the API). Slowness on `next dev` is expected and not caused by the UI.

- 2026-12-22 — Roshik prototype, step 0 (branch `feature/roshik-prototype`): booking prices corrected. One pure function, `apps/api/src/modules/pricing/quote.ts`, now prices both `GET /listings/:id/availability` and `POST /bookings`. Fixed: a per-session price was multiplied by hours; mandatory extra charges were shown but never charged; sessions under one hour could not be booked; a per-day price booked by the hour was charged per hour. Both routes accept `extraChargeIds` (optional extras) and return `lines`; the availability route also accepts `guestCount`. New listings must pair hourly or session pricing with hours, and daily pricing with days or nights. The booking panel shows the breakdown and optional extras (EN/BN); booking detail shows the saved breakdown. **Migration to apply:** `20261222000000_booking_price_lines` (adds `booking_lines`; existing bookings keep their totals and have no lines). Checks: API `tsc` clean, 300/300 tests; web `tsc` clean, 39/39 tests, lint 0 errors on the changed folders; `apps/api/scripts/verify-bookings.mts` 10/10 against a local PostgreSQL 16 with all migrations (never Neon), including 20 simultaneous requests for one hour giving exactly one booking; signed-out booking panel viewed in headless Chrome at 1280 px (EN) and 390 px (BN). NOT verified: signed-in request, host approval screen, booking detail and the changed venue form in a browser (need a Clerk session); `next build` not run.

## In progress
- Remaining from spec 12: card-to-pin hover link, dashboard "Search this area", phone bottom sheet, count-up stats, route transitions; browser check of signed-in dashboards, Bangla text and the 320 px width.

## Next steps
- Feature 13: hosts must set weekly hours per listing (seeded listings have none, so they show "not open yet"); check the signed-in host screens by hand.
- Team reviews the look in a browser and answers spec §16 (glass-on-cards vs White cards, ambient background, pin styling).
- Finish the remaining items above.

## Decisions
- Glass only on the floating layer (header, sidebar, map overlays, sheets); listing cards stay White (matches `ui-context.md` and Apple's guidance). PROPOSED.
- Contrast check found Muted on Ivory is 4.49:1 and on Soft Sage 4.01:1; white text on Sage or Sand fails (about 2.1:1). Rules added in spec §4.1.

## Important notes / blockers
- Feature 11 migrations are still not applied (see `docs/progress-tracker.md`).
