# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
Long-term listings (feature 06) and photo/video upload (feature 07) are implemented. A cross-app bug-fix and hardening pass was merged on top on 2026-12-10.

## Current Goal
Live end-to-end verification (real R2 bucket, database and Clerk sessions), then the nearby-facility map layer and the next marketplace features.

## Feature status
| Feature | Status |
|---|---|
| Clerk auth (API, web, mobile) | Implemented; real-session flows not exercised end-to-end |
| Public listing discovery (web, mobile) | Implemented |
| Interactive web map (spec 05) | Implemented except the nearby-facility layer UI |
| Long-term listings, provider CRUD (spec 06) | Complete against its Definition of Done (mocked tests) |
| Photo & video upload via R2 (spec 07) | Implemented; not verified against a real R2 bucket, database or Clerk session |
| Availability, bookings, payments, reviews, notifications, moderation, AI | Not started |

## Completed

### Backend (`apps/api`)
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

### Web (`apps/web`)
- Clerk Core 3. Pages: landing, `/listings`, `/listings/[id]` (with photo/video gallery), `/dashboard`, `/dashboard/listings` (provider create/edit form plus `MediaManager` uploads with progress, cover, reorder and delete), `/map`, `/profile`, `/sign-in`, `/sign-up`.
- Shared `ListingCard` with cover image (`ListingCover`) and correct price units (`/ month` for long-term; `/ night`, `/ day` or `/ hour` for short-term).
- Dashboard categories: Homes → `LONG_TERM`, Stays → `SHORT_TERM`, Venues → `propertyType=VENUE,HALL`. Activities, Sports and Games are shown disabled as "Coming soon".
- `/map`: list/map toggle, cover thumbnails and popups, marker↔card selection, "Search this area". Location search is debounced and abortable. Choosing a result or granting geolocation moves the map and searches that area.
- ESLint 9 flat config (`eslint-config-next`); `pnpm lint` passes with 0 errors.

### Mobile (`apps/mobile`, package `@rent-nest/mobile`)
- Clerk Expo auth (email/password, email-code sign-up, Google SSO, secure token cache, protected route groups).
- Explore tab with API search, category filters (same mapping as web) and loading/empty/error/refresh states. Saved, Bookings, Inbox and Profile tabs are placeholders.
- Fixed on 2026-12-10: listing images (`media[].fileUrl`), category filters, Clerk error display, and non-JSON responses. Removed Expo starter files and added a `typecheck` script.

## In Progress / Remaining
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

## Up Next
1. Live R2 + database + Clerk verification of provider listing and media flows.
2. API tests for auth bootstrap and location endpoints.
3. Shared contracts in `packages/types`.
4. Nearby-facility map layer.

## Architecture Decisions
- Clerk is the only authentication provider; the backend maps the verified Clerk subject to the application `User`.
- Client-supplied IDs, roles and file URLs are never trusted. New users receive only `CUSTOMER`, and the server derives media `fileUrl`.
- Only public (approximate) coordinates leave the API for non-owners.
- Uploads go directly from the browser to R2 via presigned `PUT`; the API confirms and records them.
- Discovery categories without data-model support are shown disabled as "Coming soon" (decided 2026-12-10).
- Rate limiting and caching are in-process (single API instance). Set `TRUST_PROXY` behind a proxy.
- ESLint is pinned to v9 because the Next ESLint plugins do not support v10 yet.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by a feature spec but does not exist.
- `docs/feature-spec/06-shport.md` is an empty, untracked local file (the real spec is `06-longtermlisting.md`). Delete it?

## Session Notes
- **2026-12-10, merge of the bug-fix pass with features 06/07.**
  - My fixes were rebased onto the teammate's feature commits. Conflicts were resolved so both sets of work are kept: the listing fixes moved into `service.ts`, and the cards, map and detail page keep the cover images and gallery.
  - Fixed 3 lint errors in the new feature code: `set-state-in-effect` twice in `/dashboard/listings`, plus an `<a>` used instead of `Link`, and `Math.random` during render in `media-manager.tsx`.
  - Results: `pnpm typecheck` passed (API, web, mobile); `pnpm lint` reported 0 errors and 6 `<img>` warnings; `pnpm --filter @rent-nest/api test` passed 44/44 (41 existing plus 3 new: malformed-ID 404, comma `propertyType`, invalid filter/bounds); `pnpm build` passed (API, web).
  - Not run: live database, R2, Nominatim/Overpass, browser/device, or real Clerk sessions.
- 2026-12-10 (earlier): bug-fix pass. A smoke test against a dummy database confirmed the validation and rate-limit responses.
- 2026-12-10 (teammate): features 06 and 07. API tests 41/41, typecheck and builds passed.
- 2026-12-09: interactive map. 2026-12-08: Clerk Core 3 upgrade, web foundation and dashboard.

## Git Progress
- Branch `features/interactive-map`: the teammate's feature 06/07 commits, followed by the bug-fix commit, pushed to GitHub on 2026-12-10.
