# Rent & Nest — Project structure

Where things live and the rules for adding to them. To find the files of one feature, read [`FEATURES.md`](FEATURES.md).

**The idea:** code is grouped by **feature**, with the same folder name in the API and the web app. You mostly work in your own folders and rarely touch shared files.

## Layout

```text
Rent-nest/
├─ apps/
│  ├─ api/                        Express 5 + Prisma 7 + PostgreSQL. All business rules and permissions.
│  │  ├─ prisma/
│  │  │  ├─ schema/               base.prisma plus one file per area
│  │  │  ├─ migrations/
│  │  │  └─ seed*.ts
│  │  ├─ scripts/                 one-off tools and verify-*.mts checks against a local database
│  │  └─ src/
│  │     ├─ app.ts, server.ts     app.ts mounts modules/index.ts
│  │     ├─ core/                 db, errors, gemini, rate-limit, caches, uuid
│  │     └─ modules/
│  │        ├─ index.ts           every API address, in one list
│  │        └─ <feature>/
│  └─ web/                        Next.js 16 website
│     ├─ app/                     page addresses only; a page picks a feature component
│     ├─ features/<feature>/
│     └─ shared/                  api/ (client, auth-api), i18n/, ui/, mode.ts
└─ docs/
```

`apps/api/src/modules/`: `admin`, `agreements`, `ai-description`, `analytics`, `auth`, `availability`, `bookings`, `chatbot`, `earnings`, `experiences`, `favourites`, `host`, `inquiries`, `listings`, `locations`, `long-term`, `matching`, `media`, `messages`, `neighbourhood`, `notifications`, `payments`, `price-coach`, `pricing`, `reviews`, `search`, `venues`, `visits`.

`apps/web/features/`: `admin`, `agreements`, `ai-description`, `analytics`, `auth`, `availability`, `bookings`, `chatbot`, `dashboard`, `earnings`, `experiences`, `favourites`, `host`, `inquiries`, `landing`, `listings`, `long-term`, `map`, `matching`, `media`, `messages`, `neighbourhood`, `notifications`, `payments`, `price-coach`, `profile`, `reviews`, `search`, `shell` (header, footer, theme), `venues`, `visits`.

`listings` holds only what every listing type shares.

## File names

| File | Holds |
|---|---|
| API `<feature>.routes.ts` | addresses, who may call them, reading the request, sending the answer |
| API `<feature>.validation.ts` | checking input |
| API `<feature>.service.ts` | the steps of the feature and its database queries |
| API `<feature>.rules.ts` | small pure calculations and decisions |
| API `<feature>.<topic>.ts` | one other topic, such as `bookings.email.ts` |
| Web `<feature>.api.ts` | calls to our API |
| Web `<feature>.types.ts` | shared types |
| Web `components/` | screens and their parts |
| Web `use-<name>.ts` | loading data and screen state |
| Web `<feature>.css` | its styles |
| `*.test.ts` | next to the file it tests |

## I need to find…

| What | Where |
|---|---|
| Every API address | `apps/api/src/modules/index.ts` |
| Sign-in and role checks | `apps/api/src/modules/auth/` |
| Database tables | `apps/api/prisma/schema/*.prisma` |
| Shared web API client | `apps/web/shared/api/client.ts` |
| Translations (English, Bangla) | `apps/web/shared/i18n/en.ts`, `bn.ts` |
| Global styles | `apps/web/app/globals.css`, `apps/web/app/theme.css`, `apps/web/app/styles/` |
| Old address redirects | `apps/web/next.config.ts` |
| Feature specs | `docs/feature-spec/` |

## Database schema files

`base` (generator and datasource) · `identity` (users, roles, provider profiles) · `listings` (listings, details, media, amenities) · `discovery` (favourites, search history) · `bookings` (bookings, availability, experience sessions) · `inquiries-visits` · `messages` (chat, reports, blocks) · `payments` · `reviews` · `notifications` (notifications, reminders) · `moderation` (moderation records, admin audit log) · `ai`.

A model can use a model from another file; Prisma reads the folder as one schema.

## Who owns what

| Member | API modules | Web features |
|---|---|---|
| Labiba | `long-term`, `media`, `analytics`, `ai-description` | the same names |
| Kazi | `locations`, `neighbourhood`, `availability`, `agreements`, `listings/listings.coordinates.ts` | `map`, `neighbourhood`, `availability`, `agreements` |
| Abdullah | `bookings`, `inquiries`, `visits`, `reviews`, `admin` | the same names |
| Maisha | `venues`, `search`, `favourites`, `notifications`, `chatbot` | the same names |

Shared by the team: `auth`, `listings`, `host`, `messages`, `core`, `shared`, `shell`, `dashboard`, `landing`, `profile`. Change shared files rarely, keep edits small, and say so in your pull request.

## Rules

1. **Work in your feature folders.** Use another feature through what it exports, and tell its owner.
2. **New API feature:** create `modules/<feature>/` and add one line to `modules/index.ts`. Order matters where addresses overlap: `long-term` must stay ahead of `listings` so `/me` is not read as an ID.
3. **New web feature:** create `features/<feature>/`. Keep pages in `app/` thin.
4. **Shared code** goes in `core/` (API) or `shared/` (web) only when two or more features need it. Neither imports a feature.
5. **Permissions** are enforced by the API, never only in the screen.
6. **Migrations:** one per pull request, with a unique timestamp. Never edit an applied one.
7. **Before a pull request:** `pnpm typecheck`, both test suites, `pnpm lint`, `pnpm format:check`, `pnpm build`. The type check skips `apps/api/scripts/`, so run your `verify-*` script after moving service code.
8. **Progress:** update your tracker in `docs/progress/`; record problems and fixes in `docs/issu-sol.md`.
9. **Git:** work on a `feature/<nn>-<topic>` branch; only the Team Lead merges.

## Updating a branch made before the cleanup

```bash
git fetch origin
git merge origin/main
pnpm install
pnpm --filter @rent-nest/api prisma:generate
```

Git follows moved files, so most edits carry over. If a file you changed was split or deleted, move your change into the new file:

| Old | New |
|---|---|
| `modules/<feature>/routes.ts`, `service.ts` | `modules/<feature>/<feature>.routes.ts`, `<feature>.service.ts` |
| `modules/listings/` long-term, media, AI description, price coach and search code | `modules/long-term/`, `media/`, `ai-description/`, `price-coach/`, `search/` |
| `modules/listings/` short-term provider code | `modules/venues/` |
| `modules/bookings/auth.ts` | `modules/auth/auth.require-user.ts` |
| `modules/reminders/` | `modules/notifications/` |
| `modules/admin-operations/` | `modules/admin/operations/` |
| `features/<feature>/api.ts` | `features/<feature>/<feature>.api.ts` |
| Calls in `features/listings/api.ts` | each feature's own `.api.ts`; types in `listings.types.ts` |
| `shared/shell/` | `features/shell/` |

## Not done yet

- One translation file per feature.
- A lint rule that blocks imports into another feature's internals.
- A shared `packages/contracts` for types and validation.
- Real GitHub usernames in `.github/CODEOWNERS`.
