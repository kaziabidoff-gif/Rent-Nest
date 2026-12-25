> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Rent & Nest — Web Application Implementation

The repository currently has:
- `apps/api` — existing Express + TypeScript API.
- `apps/web` — currently empty.
- `apps/mobile` — currently empty.
- pnpm workspace and Turborepo configured.

## Objective
Implement the Rent & Nest web application in `apps/web` using Next.js, React, and TypeScript.

## Instructions

1. Read `AGENTS.md` and all relevant project documentation before implementation, especially:
   - `docs/code-standards.md`
   - `docs/project-overview.md`
   - `docs/ui-context.md`
   - `docs/architecture-context.md`
   - `docs/roles-and-permissions.md`
   - `docs/api-conventions.md`
   - Authentication feature specification, if available.

2. Inspect the existing API and authentication implementation. Do not replace or break existing backend functionality.

3. Initialize a proper Next.js application inside `apps/web`.

4. Implement the initial user-facing application:
   - Landing page
   - Navigation and responsive layout
   - Property listing/browsing page
   - Property details page
   - Sign-in and sign-up experience using the existing Clerk application
   - Appropriate loading, error, and empty states

5. Follow the project's UI context and design standards. Do not invent business requirements or database fields.

6. Connect the frontend to the existing Express API. Use environment variables for API URLs. Do not expose secrets in browser code.

7. Configure the root Turborepo and pnpm workspace so that:
   - `pnpm dev` starts the API and web app.
   - `pnpm build` builds both.
   - `pnpm typecheck` checks both.

8. Preserve the existing Neon database, Prisma schema, Docker configuration, and API functionality. Do not reset or modify production data.

9. Add or update `.env.example` with placeholder values only. Never read, print, or commit actual `.env` secrets.

10. Update `docs/progress-tracker.md` with completed work, outstanding tasks, and verified decisions.

## Verification
- Install dependencies using pnpm.
- Run typecheck and build.
- Start the project using `pnpm dev`.
- Confirm the API and Next.js web app both start successfully.
- Report the local URL for the website and any required environment configuration.

Do not implement the mobile app in this task. Focus on a working web application first.