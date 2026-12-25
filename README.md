# Rent & Nest

A rental marketplace for Bangladesh: long-term homes, short-term stays and bookable spaces, with an Express API and a Next.js website that works on computers and phones.

**Looking for a feature's code? Start with [the feature guide](docs/FEATURES.md).**

## Repository layout

| Path | What it is |
|---|---|
| `apps/api` | Express 5 + Prisma 7 API (PostgreSQL/Neon, Clerk auth). Dockerized. |
| `apps/web` | Next.js 16 website (Clerk, Leaflet map). |
| `docs/` | Product, architecture, standards, feature specs and the progress tracker. |

## Getting started

Requires Node 24 and pnpm (version pinned in `package.json`).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env       # fill in Neon + Clerk values
cp apps/web/.env.example apps/web/.env       # see "Web app settings" below

pnpm --filter @rent-nest/api prisma:generate
pnpm --filter @rent-nest/api prisma:migrate:deploy
pnpm --filter @rent-nest/api db:seed          # optional demo data — never run against production

pnpm dev                                      # API on :4000, web on :3000
```

### Web app settings

These go in `apps/web/.env`; the names are listed in [`apps/web/.env.example`](apps/web/.env.example).

| Name | What it is |
|---|---|
| `NEXT_PUBLIC_API_URL` | where the API runs; `http://localhost:4000` if left out |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key, used only on the server |

Run the API in Docker instead: `docker compose up --build` (reads `apps/api/.env`).

## Workspace scripts

| Command | Runs |
|---|---|
| `pnpm dev` | All dev servers through Turborepo |
| `pnpm build` | API (`tsc`) and web (`next build`) production builds |
| `pnpm typecheck` | TypeScript checks for API and web |
| `pnpm lint` | ESLint (web only so far) |
| `pnpm format:check` | Prettier check (`pnpm format` rewrites) |

Tests run per app: `pnpm --filter @rent-nest/api test` and `pnpm --filter @rent-nest/web test`.

## Documentation

Start with [`AGENTS.md`](AGENTS.md) for the workflow, then:

- [`docs/FEATURES.md`](docs/FEATURES.md) — each feature's files, tests and likely changes
- [`docs/project-structure.md`](docs/project-structure.md) — folders, file names, rules
- [`docs/project-overview.md`](docs/project-overview.md) — product scope, roles, modules
- [`docs/architecture-context.md`](docs/architecture-context.md) — stack and boundaries
- [`docs/code-standards.md`](docs/code-standards.md) — coding conventions
- [`docs/database-design.md`](docs/database-design.md) — data model and open decisions
- [`docs/feature-spec/`](docs/feature-spec/) — per-feature specifications
- [`docs/progress-tracker.md`](docs/progress-tracker.md) — current status, what's done and what's next
- [`docs/issu-sol.md`](docs/issu-sol.md) — issue and solution log
