# Rent & Nest — Where to find things (team guide)

**For:** all four team members. **Read this before your next pull.**
The repo was reorganised by **feature**. No behaviour changed: files only moved. Old paths in your branches and notes will not exist any more (map below).

The idea in one line: *everything for one feature lives together*, so you mostly work inside your own folders and rarely touch shared files.

## 1. The three apps

| App | Folder | What it is |
|---|---|---|
| API (backend) | `apps/api` | Express + Prisma + PostgreSQL. All business rules and permissions. |
| Web | `apps/web` | Next.js website. |
| Mobile | `apps/mobile` | Expo app (**not reorganised yet**). |

## 2. "I need to find the…" cheat sheet

| I need… | Look here |
|---|---|
| **API route / "controller"** (URL, request in, response out) | `apps/api/src/modules/<feature>/routes.ts` |
| **Business logic** (rules, workflow) | `apps/api/src/modules/<feature>/service.ts` |
| **Database queries** (Prisma calls) | inside `apps/api/src/modules/<feature>/service.ts` (there is no separate query layer; routes stay thin) |
| **Input validation** | `apps/api/src/modules/<feature>/validation.ts` (or `rules.ts` for pure business rules) |
| **API tests** | next to the code: `apps/api/src/modules/<feature>/*.test.ts` |
| **List of all API URLs** | `apps/api/src/modules/index.ts` (one line per router) |
| **Login / current user / roles check** | `apps/api/src/modules/auth/` (`middleware.ts`, `user-service.ts`); booking-style role guards in `modules/bookings/auth.ts` |
| **Database tables (schema)** | `apps/api/prisma/schema/*.prisma` (one file per domain, see §4) |
| **Database migrations** | `apps/api/prisma/migrations/` |
| **Seed data** | `apps/api/prisma/seed.ts`, `seed-media.ts` |
| **Shared API helpers** (db client, rate limit, caches) | `apps/api/src/core/` |
| **File storage (R2) / photo upload** | `apps/api/src/modules/listings/media/` |
| **AI description (Gemini)** | `apps/api/src/modules/listings/ai-description/` |
| **Listing search / filters** | `apps/api/src/modules/listings/search/` |
| **Web page (URL → screen)** | `apps/web/app/<url>/page.tsx` (thin: it just renders a feature component) |
| **Web feature UI components** | `apps/web/features/<feature>/components/` |
| **Web → API calls** | `apps/web/features/<feature>/api.ts`; the shared client (`apiRequest`, `ApiError`) is `apps/web/shared/api/client.ts` |
| **Feature CSS** | `apps/web/features/<feature>/<feature>.css` (global styles: `apps/web/app/globals.css`, `theme.css`) |
| **Header / footer / theme / language switch** | `apps/web/shared/shell/` |
| **Reusable UI bits** (loading, empty, error states) | `apps/web/shared/ui/` |
| **Translations (English / Bangla)** | `apps/web/shared/i18n/en.ts` and `bn.ts` |
| **Web tests** | next to the code: `apps/web/features/**/*.test.ts`, `apps/web/shared/**/*.test.ts` |
| **Redirects for old URLs** | `apps/web/next.config.ts` |
| **Feature specs** | `docs/feature-spec/` |
| **Your progress tracker** | `docs/progress/` (copy `_template.md`) |
| **Problems and verified fixes** | `docs/issu-sol.md` |

## 3. Features and where each one lives

| Feature | API (`apps/api/src/modules/…`) | Web (`apps/web/features/…`) | Main web pages (`apps/web/app/…`) |
|---|---|---|---|
| Auth / profile | `auth/` | `auth/`, `profile/` | `sign-in`, `sign-up`, `profile` |
| Host onboarding | `host/` | `host/` | `host/apply`, `host/…` |
| Admin | `admin/` | `admin/` | `admin/…` |
| Listings (long and short term) | `listings/` | `listings/`, `venues/` | `listings`, `host/listings`, `host/venues` |
| Search, map, nearby | `listings/search/`, `locations/`, `neighbourhood/` | `map/`, `neighbourhood/` | `map`, `listings` |
| Favourites | `favourites/` | `favourites/` | `dashboard/saved` |
| Bookings | `bookings/`, `availability/` | `bookings/` | `dashboard/bookings`, `host/bookings`, `bookings/[id]` |
| Inquiries | `inquiries/` | `inquiries/` | `dashboard/inquiries`, `host/inquiries`, `inquiries/[id]` |
| Visits | `visits/` | `visits/` | `dashboard/visits`, `host/visits`, `visits/[id]` |
| Reviews | `reviews/` | `reviews/` | `reviews`, `admin/reviews` |
| Notifications | `notifications/` | (page in `app/notifications`) | `notifications` |
| Dashboards / landing | — | `dashboard/`, `landing/` | `dashboard`, `/` |

## 3b. Who owns what

Worked out from who committed each feature in the git history. **If a row is wrong, tell the Team Lead and we fix it here.** "Owner" means: you review changes in these folders and you are the first person to ask. Paths are relative to `apps/api/src/modules/` (API), `apps/web/features/` (web) and `apps/web/app/` (pages).

| Member | Features | API files (`modules/…`) | Web files (`features/…`) | Pages (`app/…`) | Database (`apps/api/prisma/schema/…`) |
|---|---|---|---|---|---|
| **Kazi Abiduzzaman** | Auth and web foundation, Docker/infra, long-term listings, interactive map, neighbourhood insights, admin dashboard, role dashboards, host mode, landing, i18n, notifications | `auth/`, `host/`, `admin/`, `notifications/`, `neighbourhood/`, `locations/`, `listings/` (routes, service, provider-service, validation, serializers) | `auth/`, `admin/`, `host/`, `dashboard/`, `landing/`, `map/`, `neighbourhood/`, `notifications/`, `profile/`; `shared/` (shell, i18n, ui, api client) | `admin/`, `host/`, `dashboard/`, `sign-in`, `sign-up`, `profile`, `map`, `notifications`, `/` | `base`, `identity`, `moderation`, `notifications` |
| **Maisha (KaziMaishaRahma)** | Short-term venue and stay listings, unified search and filters, favourites, short-term cover photos | `favourites/`, `listings/search/`, `listings/short-term/` | `venues/`, `favourites/`, `listings/` (cards, filters, search) | `listings`, `host/venues`, `dashboard/saved` | `discovery` |
| **Labiba Rahman Oroni** | AI property description generator, photo and video upload (R2 / Tigris storage) | `listings/ai-description/`, `listings/media/` | `listings/components/` (media manager, gallery, AI description assistant) | (used inside the host listing forms) | `ai` and the media part of `listings` |
| **Cosmic-ThunderBoT** | Short-term booking requests, reviews and ratings, long-term inquiries and visit scheduling, AI property matching | `bookings/`, `availability/`, `reviews/`, `inquiries/`, `visits/` | `bookings/`, `reviews/`, `inquiries/`, `visits/` | `bookings/[id]`, `provider/*/[id]`, `inquiries/[id]`, `visits/[id]`, `reviews`, `dashboard/{bookings,inquiries,visits}`, `host/{bookings,inquiries,visits}` | `bookings`, `inquiries-visits`, `reviews`, `payments` |

Shared files that belong to **everyone** (change them rarely, keep edits small, mention them in your PR): `apps/api/src/modules/index.ts` (one line per feature), `apps/web/shared/i18n/en.ts` and `bn.ts` (add your own keys), `docs/progress-tracker.md`.

**Branch still outside this structure:** `feature/ai-property-matching` (Cosmic-ThunderBoT) was pushed with the old paths (`apps/api/src/matching/`, `apps/web/app/matching/`). When it is merged, it moves to `apps/api/src/modules/matching/` and `apps/web/features/matching/` (page stays at `apps/web/app/matching/`).

## 4. Database schema files (`apps/api/prisma/schema/`)

`base` (generator + datasource) · `identity` (users, roles, provider profiles) · `listings` (listings, details, media, amenities) · `discovery` (favourites, search history) · `bookings` (bookings, availability) · `inquiries-visits` (inquiries, visits, agreements) · `payments` · `reviews` · `notifications` · `moderation` (moderation, admin audit log) · `ai`.
Prisma merges the folder into one schema, so a model can reference a model in another file.

## 5. Old path → new path

| Old | New |
|---|---|
| `apps/api/src/<feature>/…` | `apps/api/src/modules/<feature>/…` |
| `apps/api/src/db.ts`, `src/lib/*` | `apps/api/src/core/…` |
| `apps/api/prisma/schema.prisma` | `apps/api/prisma/schema/*.prisma` |
| `apps/api/src/listings/{r2-storage,media-presenter,cover-photo}.ts` | `modules/listings/media/` |
| `apps/api/src/listings/description-generator.ts` | `modules/listings/ai-description/` |
| `apps/api/src/listings/search.ts` | `modules/listings/search/` |
| `apps/web/app/components/*`, `apps/web/components/*` | `apps/web/features/<feature>/components/` or `apps/web/shared/{shell,ui}/` |
| `apps/web/lib/api.ts` | `shared/api/client.ts` (client, `ApiError`), `features/listings/api.ts`, `features/favourites/api.ts`, `features/map/api.ts` |
| `apps/web/lib/i18n/` | `apps/web/shared/i18n/` |
| `apps/web/lib/*-api.ts` | `features/host/api.ts`, `features/admin/api.ts`, `features/neighbourhood/api.ts`, `shared/api/auth-api.ts` |
| `apps/web/app/*.css` (booking, review, landing, shell, auth) | beside their feature in `features/<feature>/` or `shared/shell/` |
| `docs/MAISHA_*.md` | `docs/walkthroughs/` |
| URLs `/bookings`, `/inquiries`, `/visits`, `/provider/{bookings,inquiries,visits}` | redirect to `/dashboard/*` and `/host/*` (detail pages `/bookings/:id` etc. unchanged) |

## 6. Rules of the road

1. **Work inside your feature folders.** Add new code in `modules/<feature>/` (API) and `features/<feature>/` (web).
2. **New API feature:** create `modules/<feature>/` and add **one line** to `modules/index.ts`. You do not edit `app.ts`.
3. **New tables:** put them in your own `prisma/schema/<feature>.prisma`. One migration per PR, unique timestamp. Never edit an applied migration.
4. **Keep routes thin.** Validation and checks in `validation.ts`, rules and queries in `service.ts`. Permissions are enforced on the API, never only in the UI.
5. **Shared code** goes in `core/` (API) or `shared/` (web) only when two or more features need it.
6. **Do not import another feature's internals.** Use its exported functions or API, and tell its owner. (Convention for now; no lint rule yet.)
7. **Update your tracker** in `docs/progress/` at the end of every session.
8. **Git:** `feature/<nn>-<topic>` branches. Only the Team Lead merges into the shared branch.

## 7. What to do with your existing branch

Your branch still uses the old paths. After the structure branch is merged, update yours:
```bash
git fetch origin
git checkout <your-branch>
git merge origin/integration/all-features     # or rebase, as agreed with the Team Lead
```
Git follows moved files, so most of your edits carry over to the new locations. If a file shows as "deleted by them / modified by us", it was moved: apply your change to the new path from §5. Then run the checks:
```bash
pnpm install
cd apps/api && npx prisma generate && npx tsc --noEmit && pnpm test
cd ../web && npx tsc --noEmit && pnpm lint && pnpm test
```
`prisma generate` is needed because the schema is now a folder. If Prisma complains, check that `apps/api/prisma.config.ts` has `schema: "prisma/schema"`.

## 8. Not changed yet

Mobile app layout, per-feature translation files, an import-boundary lint rule, a shared `packages/contracts`, and real CODEOWNERS are still to do. Full layout and rules: `docs/project-structure.md`.
