# Rent & Nest — Project Structure

**Status:** Adopted 2026-12-19 (branch `refactor/feature-structure`). Applies on top of `docs/code-standards.md` and `docs/architecture-context.md`.
**Idea:** group code by **feature**, not by file type. One feature = one folder per app, so each member works in their own folders and the shared files rarely change.

## Layout

```text
Rent-nest/
├─ apps/
│  ├─ api/
│  │  ├─ prisma/
│  │  │  ├─ schema/          # base.prisma (generator + datasource) + one file per domain
│  │  │  ├─ migrations/
│  │  │  └─ seed*.ts
│  │  └─ src/
│  │     ├─ app.ts, server.ts      # app.ts is generic; it mounts modules/index.ts
│  │     ├─ core/                  # db, rate-limit, caches, uuid (no feature logic)
│  │     └─ modules/
│  │        ├─ index.ts            # ONE line per router: the API route registry
│  │        └─ <feature>/          # routes.ts, service.ts, validation.ts, *.test.ts
│  ├─ web/
│  │  ├─ app/                      # Next.js routes only (thin pages) + globals.css, theme.css
│  │  ├─ features/<feature>/       # components/, api.ts, <feature>.css, *.test.ts
│  │  └─ shared/                   # api/ (client, auth-api), i18n/, shell/, ui/, mode.ts
│  └─ mobile/                      # Expo app (unchanged for now)
└─ docs/
   ├─ feature-spec/                # one spec per feature (numbered)
   ├─ progress/                    # personal trackers (see progress/README.md)
   ├─ progress-tracker.md          # team-level integration log
   └─ walkthroughs/                # personal test walkthroughs
```

### API feature modules (`apps/api/src/modules/`)
`admin`, `auth`, `availability`, `bookings`, `favourites`, `host`, `inquiries`, `listings`, `locations`, `neighbourhood`, `notifications`, `reviews`, `visits`.
`listings/` is grouped by concern: `media/` (R2 storage, cover photo, media presenter), `ai-description/` (Gemini description generator), `search/`, `short-term/`; its routes still live in one router.

### Prisma schema files (`apps/api/prisma/schema/`)
`base` · `identity` (users, roles, provider profiles) · `listings` (listings, details, media, amenities) · `discovery` (favourites, search history) · `bookings` (bookings, availability) · `inquiries-visits` (inquiries, visits, rental agreements) · `payments` · `reviews` · `notifications` · `moderation` (moderation records, admin audit log) · `ai`.
Models may reference models in other files; Prisma merges the folder into one schema.

### Web features (`apps/web/features/`)
`admin`, `auth`, `bookings`, `dashboard`, `favourites`, `host`, `inquiries`, `landing`, `listings`, `map`, `neighbourhood`, `notifications`, `profile`, `reviews`, `venues`, `visits`.
`shared/` holds code used by several features: `api/client.ts` (API base URL, `ApiError`, `apiRequest`), `api/auth-api.ts`, `i18n/`, `shell/` (header, footer, theme), `ui/`, `mode.ts`.

## Rules
1. **Own your feature folder.** Add new code inside your feature's folder (`modules/<feature>/`, `features/<feature>/`, `prisma/schema/<feature>.prisma`). Touch another feature's folder only through its public functions, and tell its owner.
2. **Adding a new API feature:** create `modules/<feature>/`, add one line to `modules/index.ts`, add models in your own `prisma/schema/<feature>.prisma`. Do not edit `app.ts`.
3. **Adding a new web feature:** create `features/<feature>/`, put feature CSS beside it and import it where the feature is used. Pages in `app/` stay thin and import from `features/`.
4. **Shared code** goes in `core/` (API) or `shared/` (web) only when two or more features need it.
5. **Routes:** customer pages live under `/dashboard`, provider pages under `/host`, admin under `/admin`. Old list URLs (`/bookings`, `/provider/bookings`, …) redirect via `apps/web/next.config.ts`.
6. **Migrations:** one migration per PR, with a unique timestamp. Never edit an applied migration.
7. **Progress:** update your personal tracker every session (`docs/progress/`). Record problems and verified fixes in `docs/issu-sol.md`.
8. **Git:** `feature/<nn>-<topic>` branches; only the Team Lead merges into the shared branch (see the Member Development Workflow PDF in `docs/`).

## Not done yet (follow-ups)
- Mobile (`apps/mobile`) still uses `components/ constants/ services/ types/`; move to `src/features/<feature>/` in a separate PR with a working Expo install.
- Split `shared/i18n/en.ts` / `bn.ts` into one dictionary per feature.
- Lint rule blocking imports into another feature's internals (e.g. `eslint-plugin-boundaries`); today this is a convention only.
- `packages/contracts` for shared types/validation once web, mobile and API actually share them.
- Split `modules/listings/` into separate routers (long-term, short-term, media, AI description, search).
- Fill in `.github/CODEOWNERS` with real GitHub usernames, then enable "require review from Code Owners" on the shared branch.
