# Rent & Nest

A rental marketplace for Bangladesh: long-term homes, short-term stays and bookable spaces, with a shared Express API used by a Next.js website and an Expo mobile app.

## Repository layout

| Path | What it is |
|---|---|
| `apps/api` | Express 5 + Prisma 7 API (PostgreSQL/Neon, Clerk auth). Dockerized. |
| `apps/web` | Next.js 16 website (Clerk, Leaflet map). |
| `apps/mobile` | Expo SDK 58 app (Expo Router, Clerk). |
| `packages/*` | Reserved for shared `api-client`, `types` and `validation` packages — currently empty. |
| `docs/` | Product, architecture, standards, feature specs and the progress tracker. |

## Getting started

Requires Node 24 and pnpm (version pinned in `package.json`).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env       # fill in Neon + Clerk values
cp apps/web/.env.example apps/web/.env       # Clerk publishable/secret keys, API URL
cp apps/mobile/.env.example apps/mobile/.env # Clerk publishable key, API URL reachable from the device

pnpm --filter @rent-nest/api prisma:generate
pnpm --filter @rent-nest/api prisma:migrate:deploy
pnpm --filter @rent-nest/api db:seed          # optional demo data — never run against production

pnpm dev                                      # API on :4000, web on :3000
pnpm --filter @rent-nest/mobile start         # Expo dev server
```

Run the API in Docker instead: `docker compose up --build` (reads `apps/api/.env`).

## Workspace scripts

| Command | Runs |
|---|---|
| `pnpm dev` | All dev servers through Turborepo |
| `pnpm build` | API (`tsc`) and web (`next build`) production builds |
| `pnpm typecheck` | TypeScript checks for API, web and mobile |
| `pnpm lint` | ESLint (web only so far) |

There are no automated tests yet.

## Documentation

Start with [`AGENTS.md`](AGENTS.md) for the workflow, then:

- [`docs/project-overview.md`](docs/project-overview.md) — product scope, roles, modules
- [`docs/architecture-context.md`](docs/architecture-context.md) — stack and boundaries
- [`docs/code-standards.md`](docs/code-standards.md) — coding conventions
- [`docs/database-design.md`](docs/database-design.md) — data model and open decisions
- [`docs/feature-spec/`](docs/feature-spec/) — per-feature specifications
- [`docs/progress-tracker.md`](docs/progress-tracker.md) — current status, what's done and what's next
- [`docs/issu-sol.md`](docs/issu-sol.md) — issue and solution log
