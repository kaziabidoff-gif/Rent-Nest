# Rent & Nest — Project Tracker

> Updated after every development session. Record only actual progress and verified decisions.

## Current Phase
Short-Term Booking Requests & Cancellation — implementation

## Current Goal
Implement and verify the short-term booking and long-term inquiry/visit flows across the Express API and existing Next.js web application.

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
- Provider listing CRUD, media, favourites and payments remain outside this implementation. No Expo/mobile app or Google Calendar integration currently exists in the workspace.

## Up Next
- Typecheck and build the API and web packages in an environment with Node.js and pnpm.
- Validate and apply the PostgreSQL migration against a non-production database; verify Clerk customer and provider flows with configured test accounts.
- Add focused automated tests for booking authorization, state transitions, availability and concurrent reservation conflicts.
- Continue existing authentication/dashboard verification and test follow-up as environment access permits.

## Architecture Decisions
- Clerk remains the only authentication provider; the backend maps the verified Clerk subject to the application `User`.
- No Prisma schema or migration change was required: the existing schema already provides unique Clerk IDs/emails, `isActive`, and unique user-role assignments.
- Client-supplied IDs and roles are not accepted; new users receive only `CUSTOMER`.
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

## Git Progress
- Changes are uncommitted in the working tree; no commit was created.

## Feature Finalization
- Backend implementation is complete for this scope; finalization remains pending API test coverage and review.
