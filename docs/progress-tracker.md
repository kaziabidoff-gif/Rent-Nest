# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
AI Smart Property Matching implementation

## Current Goal
Complete verified customer reviews and ratings on the existing Clerk, Express, Prisma, and Next.js foundations.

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

## In Progress
- Review API, completed-booking eligibility, server-side Gemini audit hook, manual moderation/report queue, listing rating summaries, and customer review screens are implemented on `feature/reviews-ratings`.
- Review domain tests, workspace typecheck, Prisma validation/generation and production build passed. PostgreSQL migration and database-backed lifecycle checks remain pending.
- Live Gemini flag behavior and authenticated Clerk customer/admin flows require configured non-production credentials.
- Short-term booking API, database protection, lifecycle updates, in-app notifications, customer/provider pages, and focused domain tests are implemented on `feature/short-term-booking-request`.
- Non-production database migration and end-to-end authorization/notification/concurrency verification remain pending.
- Dashboard UI is implemented; real Clerk-session browser verification and live API data verification remain environment-dependent.
- Web authentication UI is wired to Clerk components but requires the environment keys to exercise sign-in/sign-up locally.
- Core 3 email, Google OAuth, sign-out and authenticated API flows still require a real local Clerk publishable/secret-key configuration and an available browser session.
- Google OAuth completion, refresh persistence, new-user registration and authenticated API bootstrap need end-to-end verification with a real Clerk session; the implementation now exposes failures instead of silently treating a redirect as success.
- API integration tests for Clerk token scenarios remain to be added.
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
- Reviews publish immediately unless Gemini flags them for manual administrator review; AI failures are logged and follow the approved immediate-publish policy. Administrator decisions are persisted separately from AI flags.

## Open Questions
- `docs/features/authentication-and-login.md` is referenced by the feature spec but is missing from the repository.
- Database-backed authorization, notification, migration, and concurrency checks require a non-production PostgreSQL database and Clerk test accounts.
- Database-backed review authorization/moderation checks and live Gemini audit verification require a non-production PostgreSQL database, Clerk test sessions and a Gemini test key.

## Session Notes
- 2026-12-18: Added isolated Cohere property matching with a public POST endpoint, published long-term listing hard filters, Cohere embed/rerank integration, responsive natural-language search UI, safe error/no-results states, and `COHERE_API_KEY` placeholder. No DB schema change; embeddings are requested per search. API and web typechecks passed. Cohere live calls require a configured key.
- 2026-12-16: Implemented the review/rating feature on `feature/reviews-ratings`: completed-short-term-booking eligibility; unique booking association; review create/list/edit/soft-delete/report routes; live average/count/distribution; paginated public listing section; customer review management; AI content audit logging and flag handling; administrator moderation queue and notifications. Prisma schema validation/generation, workspace typecheck/build and 11 domain tests passed. Database migration and authenticated/Gemini integration checks remain outstanding.
- 2026-12-16: Implemented the short-term booking flow on `feature/short-term-booking-request`: server availability/price calculation, customer create/list/detail/cancel routes, provider list/approve/reject routes, notification records, 24-hour expiry and completion lifecycle, customer/provider screens, idempotency and PostgreSQL overlap protection. Prisma generation/schema validation, workspace typecheck/build, and 6 domain tests passed. Migration has not been applied; DB/Clerk integration tests remain outstanding.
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

## Git Progress
- Changes are uncommitted in the working tree; no commit was created.

## Feature Finalization
- Short-term booking implementation and in-memory domain coverage are complete. Applying the migration and database-backed integration checks remain pending a non-production PostgreSQL/Clerk test environment.
