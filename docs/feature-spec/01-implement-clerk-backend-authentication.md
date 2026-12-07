# Rent & Nest — Implement Clerk Backend Authentication

## Objective
Implement the first stage of the Authentication & Login feature in the existing Express API.

## Required context
Read only:
- `AGENTS.md`
- `docs/code-standards.md`
- `docs/architecture-context.md`
- `docs/roles-and-permissions.md`
- `docs/api-conventions.md`
- `docs/features/authentication-and-login.md`
- `docs/database-design.md`

If a listed document does not exist, report it rather than inventing its contents.

## Existing architecture
- Monorepo: pnpm + Turborepo
- API: `apps/api`
- Express + TypeScript
- Prisma + PostgreSQL on Neon
- Clerk is the authentication provider.
- Existing `User.clerkUserId` is unique.
- Existing `UserRoleAssignment` stores application roles.
- Existing roles: CUSTOMER, PROVIDER, ADMIN.
- The existing Clerk development application is Rent & Nest.

## Tasks

### 1. Inspect before implementing
- Inspect existing API structure and installed versions.
- Check whether any authentication implementation already exists.
- Preserve existing health endpoints, Prisma configuration, Docker configuration and Neon connection.
- Never read or print `.env` or secret values.
- Do not run `clerk init` or create another Clerk application.

### 2. Install Clerk backend SDK
- Add the official `@clerk/express` package to `apps/api`.
- Use pnpm.
- Preserve existing dependency conventions.

### 3. Implement authentication middleware
- Configure Clerk's `clerkMiddleware()` in the Express application.
- Make Clerk authentication available to protected routes.
- Preserve public endpoints.
- Use `getAuth()` for protected-route identity.
- Return consistent 401 responses for missing or invalid sessions.

### 4. Implement application-user mapping
- Resolve the authenticated Clerk user ID to `User.clerkUserId`.
- Create an application user when one does not exist.
- Use verified Clerk profile information.
- Handle missing required email information safely.
- Assign CUSTOMER to a newly created ordinary user.
- Use a database transaction or safe concurrency strategy.
- Do not automatically link accounts by email.
- Do not overwrite an existing user's application roles.
- Reject inactive application users.
- Never accept a client-supplied user ID or role as authoritative.

### 5. Add identity endpoint
Implement:

`POST /api/v1/auth/bootstrap`

Purpose:
- Require a valid Clerk session.
- Create or retrieve the application user.
- Return the authenticated user's application profile and database roles.
- Make repeated calls safe and idempotent.

Also implement:

`GET /api/v1/auth/me`

Purpose:
- Return the currently authenticated application user.
- Do not create users as a side effect of GET.

Follow the existing API response conventions.

### 6. Testing
Cover:
- Missing token
- Invalid token
- Valid token
- New Clerk user
- Existing mapped user
- Concurrent bootstrap requests
- Duplicate email conflict
- Inactive application user
- Customer role assignment
- Client role escalation attempt

Do not connect tests to or modify production Neon data.

### 7. Environment documentation
Update `.env.example` with safe placeholders for the Clerk publishable and secret keys.

Never write actual credentials into source control.

### 8. Verification
Run:
- API typecheck
- API build
- Relevant tests
- Existing health endpoint checks where practical

Report actual results only.

### 9. Progress tracking
Before ending:
- Update `docs/progress-tracker.md`.
- Record completed work, remaining work, decisions and test results.
- Do not mark unimplemented web or mobile authentication as complete.

## Restrictions
- Do not modify the Prisma schema unless inspection proves a change is necessary.
- Do not create a migration without justification.
- Do not change the Neon database or reset data.
- Do not change Clerk sign-in settings.
- Do not implement web or mobile UI in this task.
- Do not introduce a second authentication provider.

## Completion report
List changed files, dependencies, implemented endpoints, tests and results, remaining work and progress-tracker updates.