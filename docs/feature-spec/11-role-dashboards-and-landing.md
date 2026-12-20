# Feature 11 — Role Dashboards, Host Mode and Landing Page (Web)

**Branch:** `feature/role-dashboards` (from `feature/admin-dashboard`)
**Status:** Approved plan, ready to implement
**Owner:** Kazi Abiduzzaman
**Scope:** `apps/web` (main), small `apps/api` changes listed in §9. Mobile is out of scope.
**Inspected:** `feature/admin-dashboard` @ `161b821` on 2026-12-13.

> Numbering: the repo already has specs 01–10 (07 is the photo/video upload spec), so this is **11**.

## 1. Goal
Give each role its own home after sign-in, make "become a host" a clear flow open to everyone, and give signed-out visitors a real landing page. This is placement, flow and presentation; the only new behaviour is the host application, the mode switch and the admin audit log.

## 2. Ground rules
- Read first: `AGENTS.md`, `apps/web/AGENTS.md`, `docs/ui-context.md`, `docs/roles-and-permissions.md`, `docs/api-conventions.md`, `docs/code-standards.md`, `docs/ui-ux-audit.md`, specs 05, 09, 10.
- Work with the existing code. Do not rewrite working pages; move and re-frame them.
- The API is the authority. Every mode button is navigation only; it never grants access.
- Brand colours only (8 colours in `ui-context.md`). No new colours.
- Never open or print any `.env` file.
- No new features beyond this spec. Data that has no API yet shows a "Coming soon" card (§7.4); do not build bookings, payments, reviews, reports or messaging.

## 3. Verified starting point (`161b821`)
| Area | What exists |
|---|---|
| Roles | `UserRole` = CUSTOMER, PROVIDER, ADMIN. `/auth/bootstrap` returns `roles`. |
| Host status | `ProviderProfile.verificationStatus` PENDING/VERIFIED/REJECTED + `verificationNotes` + `verificationDocumentKey`. Profile is auto-created as PENDING the first time anyone creates a venue (`ensureProviderProfile`). There is no application form and no `submittedAt`, so "applied" can't be told apart from "auto-created". |
| Provider gate | Publishing needs `PROVIDER` role + `VERIFIED` profile (`listings/service.ts:22`). Admin verify (`PATCH /admin/providers/:id`) grants `PROVIDER` and sends a notification. |
| Provider UI | Two workspaces: `/dashboard/listings` (long-term) and `/provider/venues` (short-term). No Experiences type exists (`ShortTermCategory` has no experience values). |
| Customer UI | `/dashboard` is a copy of the explore page (audit D1). Saved at `/favourites`, notifications at `/notifications`, account at `/profile`. |
| Admin | `/admin` with overview, listings, providers, users, notifications, activity (spec 09). Admin switch in the header (`auth-status.tsx`). `ModerationRecord` logs listing decisions only; other admin actions only `console.info`. |
| Map | `/map/map-search.tsx`: Leaflet, `DHAKA` default, geolocation already used once, 1 km `Circle` already drawn around a selected listing, pins `divIcon` showing only "৳" (audit M1/X3). Listings API supports `north/south/east/west` bounds. |
| Landing | `/` is a hero + 3 long-term listings; shown to everyone. Footer has © + tagline only. |
| i18n | None. `<html lang="en">`, all copy hard-coded. |
| Clerk server helpers | No `apps/web/proxy.ts` (Next 16 name for middleware), so `auth()` from `@clerk/nextjs/server` is not available yet. |
| Not in API | Bookings, inquiries/messages, payments/earnings, reviews/ratings, listing views, reports, categories CRUD, content, settings. Tables exist for some, endpoints do not. |

## 4. Decisions (approved by Pranto, 2026-12-13)
1. Three dashboards: **Customer** `/dashboard`, **Host** `/host`, **Admin** `/admin`.
2. Map beside the main column after sign-in: right side on desktop, under the main section on phones (collapsible). Centred on the user if location is allowed, else Dhaka + "Use my location". Fixed **1 km** radius. Pins show type icon + price.
3. Host toggle is visible to every signed-in user. Not an approved host → it opens the **Become a Host** page. After submitting, show exactly: **"The All Mighty Admin will see your wishes soon!"** Hosting covers spaces, activities, skills and experiences. Rejected users see the admin's reason and **Re-apply**. Last-used mode is remembered.
4. Separate **Admin mode** button, only for users holding `ADMIN`. Admin gets near-full control plus an **audit log of every admin action**.
5. Host sections include **My Listings, Venues, Experiences**.
6. Landing page only for signed-out visitors. Signed-in users visiting `/` go to their dashboard. A short **About** page stays reachable from the footer.
7. English + Bangla, with a language switch in the header on every page.
8. Mostly professional with light fun. Optional **Fun fact** card per dashboard (last phase, drop if it causes trouble).
9. Audit items in `docs/ui-ux-audit.md` are kept and folded in (IDs referenced below).
10. Host applicants may submit without an ID/photo. If a re-application omits a replacement, keep the existing document.

### Implementation decisions made in this spec (change if you disagree)
- Remembered mode is `customer | host` only, stored in `localStorage` key `rn.mode`. Admin mode is never auto-entered; it is always a deliberate click.
- Host area moves to `/host/*` (audit P1). Old routes `/dashboard/listings` and `/provider/venues*` redirect permanently.
- i18n is a small in-house dictionary (no new dependency), language in cookie `rn_lang` (`en` default).
- Cards whose data has no API show a "Coming soon" state rather than being hidden, so layouts don't jump later.

## 5. Routes and navigation per state

| Route | Signed out | Customer | Host pending / rejected | Host approved | Admin |
|---|---|---|---|---|---|
| `/` | Landing | → last mode dashboard | → `/dashboard` (or `/host` if `rn.mode=host`, which then shows status) | → `/dashboard` or `/host` per `rn.mode` | same as their customer/host state |
| `/about` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/dashboard` | → `/sign-in?redirect_url=/dashboard` | ✓ | ✓ | ✓ | ✓ |
| `/host` and `/host/*` | → sign-in | → `/host/apply` | `/host/apply` shows status | ✓ | ✓ if also approved host, else apply |
| `/host/apply` | → sign-in | form | status screen | → `/host` | as their host state |
| `/admin/*` | → sign-in | 403 page | 403 | 403 | ✓ |
| `/listings`, `/listings/[id]`, `/map` | ✓ (public) | ✓ | ✓ | ✓ | ✓ |
| `/dashboard/listings` | — | 308 → `/host/listings` | | | |
| `/provider/venues[/…]` | — | 308 → `/host/venues[/…]` | | | |

Guards: web guards are UX only. The API keeps enforcing roles (`ADMIN_REQUIRED`, provider checks). Host pages decide by `hostStatus` from `/auth/bootstrap` (§9.1).

### Header (all pages, audit G1–G7)
- Left: logo → `/` (landing or dashboard by state).
- Signed out: Explore · Map · About · **Become a Host** (link) · Language · Sign in · **Get started**.
- Signed in, customer mode: Explore · Map · Saved · Bell (unread) · **Switch to Host Mode** · Language · Avatar menu.
- Signed in, host mode: My Listings · Venues · Experiences · Bookings · Bell · **Switch to Customer Mode** · Language · Avatar menu.
- **Admin** button (Charcoal + Sand style from spec 09) only when `roles` includes `ADMIN`; sits left of the avatar. Inside `/admin` it reads **Exit admin**.
- Avatar menu: Dashboard, Account, Host status (if applied), Sign out.
- Active link: Forest underline + `aria-current="page"` (G5). Loading: avatar skeleton, no inline text (G6).
- ≤750 px: menu button opens a sheet with the same items, mode switch and language at the top (G3).
- Admin frame: no public header/footer (AD1).

### Footer (G9)
Brand description, four link groups (§13.8), contact `mailto:kaziabid.one@gmail.com`, © line. Hidden in admin.

## 6. Layouts

### 6.1 Signed-in dashboard frame (customer and host)
```
Desktop ≥1024 px                       Phone <1024 px
┌───────────── header ─────────────┐   ┌──── header ────┐
│ Greeting + mode chip              │   │ Greeting        │
├──────────────────────┬───────────┤   │ Overview cards  │
│ Overview cards (grid)│  Map      │   │ (2 per row)     │
│ Section content      │  panel    │   │ Section content │
│ Fun fact (optional)  │  sticky   │   │ ▾ Map near you  │ ← collapsible, closed by default
└──────────────────────┴───────────┘   │ Fun fact        │
                                        └─────────────────┘
```
- Main column ~ 2/3, map panel ~ 1/3, map `position: sticky; top: header height`, height `calc(100vh - header - 32px)`.
- Section navigation inside the dashboard: a tab row under the greeting (desktop) / horizontally scrollable chips with scroll fade (phone). Sections are sub-routes so Back works.
- One page container and type scale for all new pages (G8).

### 6.2 Admin frame
Admin bar (logo, "Admin", user, Exit admin) + side nav (desktop) / section select (≤1050 px, AD7). No map, no public footer.

### 6.3 Landing (signed out)
Hero → What we provide (3 cards) → How it makes life easier (4 items) → Become a Host band → small listings row (mixed types, D3) → About teaser → Footer. Copy in §13.

## 7. Dashboards and cards
Legend: **Existing** = UI and API exist, move/re-frame. **Reuse API** = API exists, new UI. **Needs endpoint** = API change in §9. **Coming soon** = no backend; show placeholder card (§7.4). **New** = new UI with no backend need.

### 7.1 Customer `/dashboard` (fixes D1, D2, D4)
Overview cards:
| Card | Data | Status |
|---|---|---|
| Saved places | count from `GET /favourites` | Reuse API |
| Unread notifications | `GET /notifications` `unread` | Reuse API |
| Nearby now | listings inside the 1 km circle (same data as map) | Reuse API |
| Upcoming bookings | — | Coming soon |
| Unread messages | — | Coming soon |

Sections (sub-routes):
| Section | Route | Status |
|---|---|---|
| Explore with map | `/dashboard` (default) — shared search (S1) + category tiles (D5/D6) + "More to explore" row | Existing, re-framed |
| Saved | `/dashboard/saved` (renders existing favourites list; `/favourites` redirects here) | Existing |
| Bookings | `/dashboard/bookings` | Coming soon |
| Inbox | `/dashboard/inbox` → notifications list for now (F2); messages later | Existing (notifications) |
| Profile | `/dashboard/profile` (A5 account card) | Existing, re-framed |

### 7.2 Host `/host` (fixes P1, P2, P4, P8, A6)
Status banner at the top while `hostStatus` ≠ VERIFIED is not possible here (guarded), but every host page shows listing-status helpers (P8).

Overview cards:
| Card | Data | Status |
|---|---|---|
| Listings needing attention | count of own listings in DRAFT/REJECTED, links to them | Reuse API (`GET /listings/me`, `GET /provider/listings`) |
| Live listings | count PUBLISHED | Reuse API |
| Pending review | count PENDING_REVIEW | Reuse API |
| Pending requests | — | Coming soon |
| Today's check-ins & activities | — | Coming soon |
| Earnings this month | — | Coming soon |
| Listing views | — | Coming soon (needs view tracking) |
| Rating | — | Coming soon |
| Host tip | static rotating tips from dictionary | New |

Sections:
| Section | Route | Status |
|---|---|---|
| My Listings (long-term homes) | `/host/listings`, `/host/listings/new`, `/host/listings/[id]/edit` — list first, form on its own page (P2) | Existing, moved |
| Venues (short-term) | `/host/venues`, `/new`, `/[id]/edit` | Existing, moved |
| Experiences | `/host/experiences` — empty state explaining it's coming | Coming soon (needs a listing type, not in this spec) |
| Bookings / Requests | `/host/bookings` | Coming soon |
| Calendar | `/host/calendar` | Coming soon |
| Inbox | `/host/inbox` → notifications | Existing |
| Earnings | `/host/earnings` | Coming soon |
| Profile | `/host/profile` — host status, admin note, application summary | Needs endpoint (§9.1) |

Both host listing lists use one shared list component, one status badge set and the same row actions (P1, P4). P3 (long-term submit-for-review) stays a separate decision from the audit; not in this spec.

### 7.3 Admin `/admin` (extends spec 09; fixes AD1–AD7)
Overview cards:
| Card | Data | Status |
|---|---|---|
| Pending host applications (+ top 5 inline) | `overview.providersPending` + list | Needs endpoint (count only submitted applications, §9.1) |
| Listings awaiting review (+ top 5 inline) | `overview.listings.PENDING_REVIEW` | Existing (AD2) |
| New users (7 days) | add `newUsers7d` to `/admin/overview` | Needs endpoint (small) |
| Open reports | — | Coming soon |
| Bookings & revenue | — | Coming soon |
| System health | `GET /health/ready` | Reuse API |

Sections:
| Section | Route | Status |
|---|---|---|
| Host applications | `/admin/hosts` (rename of `/admin/providers`, table + detail, AD4) showing application fields + approve/reject with note | Existing + Needs endpoint (fields) |
| Listing approvals | `/admin/listings?status=PENDING_REVIEW` | Existing |
| Users | `/admin/users` (URL filters, AD3) | Existing |
| Listings (all) | `/admin/listings` | Existing |
| Admin team | `/admin/team` — users with ADMIN, grant/remove via existing `PUT /users/:id/roles` | Reuse API |
| Audit log | `/admin/activity` → all admin actions from new table | Needs endpoint + schema (§9.2) |
| Notifications / broadcast | `/admin/notifications` | Existing |
| Bookings & payments | `/admin/bookings` | Coming soon |
| Reports & disputes | `/admin/reports` | Coming soon |
| Categories & locations | `/admin/categories` | Coming soon (categories are DB enums today) |
| Content | `/admin/content` | Coming soon |
| Settings | `/admin/settings` | Coming soon |

Coming-soon admin sections appear in the side nav with a small "Soon" tag. Destructive admin actions use a brand confirm dialog with the reason inside (AD6).

### 7.4 Shared card rules
- `StatCard { label, value, href?, state: loading|ready|error|soon }`. Value large, label small, whole card is a link when `href`.
- `soon`: value replaced by "Coming soon" / "শীঘ্রই আসছে", muted, not a link, `aria-disabled="true"`.
- Each card loads independently; one failing card shows its own Retry and never blanks the page.

## 8. Map panel (reuse `app/map`)
- Extract from `map-search.tsx` into `components/map/`: `BaseMap` (MapContainer + tiles + attribution), `PricePin`, `RadiusCircle`. `/map` keeps working on these; dashboard uses `NearbyMap`.
- **Location flow:** on first render show the map at Dhaka (`DHAKA` constant) with a "Use my location" button. If `navigator.permissions` reports `granted`, locate immediately. Otherwise locate only on button click (no prompt on page load). Denied/timeout (5 s) → stay on Dhaka, show one-line notice "Location is off. Showing Dhaka." with the button still available. Store nothing server-side; keep last coords in `sessionStorage` only.
- **Radius:** fixed 1 km `Circle` (reuse current style: Forest stroke, Sage fill 0.15). Fit the map to the circle bounds.
- **Data:** call existing `getMapListings` with the circle's bounding box (`north/south/east/west`), then keep only listings whose public coordinates are within 1000 m (haversine, reuse the helper from spec 10 if exported to web; else a 10-line util). No API change.
- **Pins (M1, X3):** pill `divIcon`: type icon + short price (`৳12k`, `৳850/hr` using `listing-format`). Icons: long-term home, stay, venue (by `propertyType`/category). Default White pill + Forest text; selected Forest pill + White text. Min 44 px tap height on phones (X10). Pins are buttons with `aria-label="<title>, <price>"`.
- **User dot:** small Forest dot at the user's position (not shown when using Dhaka default).
- Click pin → compact popup card (M8): image, title, price/unit, "View" link.
- Panel footer: "Open full map" → `/map?lat=…&lng=…`.
- Phone: collapsible block titled "Map near you", closed by default; map mounts only when opened (saves data).
- Host mode: same panel, shows the host's own published listings plus the 1 km circle around the user (no separate logic).
- Empty: "Nothing listed within 1 km yet." + "Open full map". Error: "Map is unavailable right now." + Retry.

## 9. API and schema changes (the only backend work)

### 9.1 Host application — Needs endpoint + migration
Migration `…_host_application` on `provider_profiles` (all nullable, no data loss):
| Column | Type | Note |
|---|---|---|
| `hosting_types` | `text[]` | values: `SPACE`, `VENUE`, `ACTIVITY`, `SKILL`, `EXPERIENCE` |
| `bio` | `varchar(600)` | |
| `city` | `varchar(100)` | |
| `area` | `varchar(100)` | |
| `submitted_at` | `timestamptz` | null = profile auto-created, not applied |
| `reviewed_at` | `timestamptz` | |

Phone stays on `users.phone`. ID/photo uses the existing `verification_document_key` (private R2 object, never public).

Endpoints (`/api/v1/host`, authenticated, rate-limited like other writes):
| Method | Path | Purpose |
|---|---|---|
| GET | `/application` | Caller's `{ status: NONE\|PENDING\|VERIFIED\|REJECTED, notes, submittedAt, application }`. NONE when no profile or `submitted_at` null (and not VERIFIED). |
| POST | `/application/document/presign` | Presigned PUT for ID/photo (image/jpeg, png, webp, pdf ≤ 5 MB), key under `verification/<userId>/…`. Reuse `r2-storage.ts`. |
| POST | `/application` | Submit or re-apply. Body `{ hostingTypes[], bio, city, area, phone, documentKey? }`. The ID/photo is optional; when omitted on re-application, an existing document is retained. Upserts profile, sets `verificationStatus=PENDING`, `submitted_at=now()`, clears notes, updates `users.phone`. 409 `ALREADY_VERIFIED` if VERIFIED; 409 `APPLICATION_PENDING` if already PENDING with `submitted_at`. Notifies all active admins (`SYSTEM` notification "New host application"). |

Validation: `hostingTypes` 1–5 known values; `bio` 20–600 chars; `city` and `area` 2–100; `phone` BD format `^(\+?880|0)1[3-9]\d{8}$`; when present, `documentKey` must start with the caller's prefix and refer to an uploaded file. Errors follow `api-conventions.md`.

Also:
- `/auth/bootstrap` and `/auth/me` add `hostStatus` (same derivation as GET `/application`). Small change to `user-service.ts`.
- `GET /admin/providers` default filter becomes "PENDING with `submitted_at` not null"; include application fields; signed GET URL for the document (admin only, 5 min).
- `PATCH /admin/providers/:id` sets `reviewed_at`; REJECTED still requires notes (already true).
- `/admin/overview` adds `newUsers7d` and counts only submitted pending applications.

### 9.2 Admin audit log — Needs endpoint + migration
New table `admin_audit_logs`: `id uuid`, `admin_id uuid → users`, `action varchar(60)`, `target_type varchar(40)`, `target_id uuid null`, `summary text`, `metadata jsonb null` (before/after of changed fields only; never secrets or document keys), `created_at`. Index `(created_at desc)`, `(admin_id, created_at)`, `(target_type, target_id)`.
- Write one row **inside the same transaction** for every admin write: user update, role change, (de)activation, provider decision, listing decision, broadcast. Replace the `console.info` lines in `admin/service.ts`.
- Actions: `USER_UPDATED`, `USER_ROLES_CHANGED`, `USER_ACTIVATED`, `USER_DEACTIVATED`, `HOST_APPROVED`, `HOST_REJECTED`, `HOST_RESET_PENDING`, `LISTING_APPROVED`, `LISTING_REJECTED`, `LISTING_FLAGGED`, `NOTIFICATION_SENT`.
- `GET /api/v1/admin/audit?adminId&action&targetType&from&to&page&limit` (admin only, read-only; no delete or edit endpoint exists for this table).
- `ModerationRecord` stays as is (listing history).

### 9.3 No other API changes
Map, saved, notifications, listings and overview counts reuse existing endpoints.

## 10. Mode switching rules
- Toggle (header + phone sheet) labels: customer mode shows **Switch to Host Mode**; host mode shows **Switch to Customer Mode**.
- Click in customer mode:
  - `hostStatus = VERIFIED` → set `rn.mode=host`, go `/host`.
  - `NONE` → go `/host/apply` (form). `rn.mode` unchanged.
  - `PENDING` / `REJECTED` → go `/host/apply` (status screen). `rn.mode` unchanged.
- Click in host mode → `rn.mode=customer`, go `/dashboard`.
- Being on any `/host/*` page as VERIFIED sets `rn.mode=host`; being on `/dashboard*` sets `customer`.
- After sign-in (default redirect) and on `/` when signed in: `rn.mode=host` and VERIFIED → `/host`, else `/dashboard`. An explicit `redirect_url` always wins (A3).
- If a host loses VERIFIED (admin reset), `/host` routes send them to `/host/apply` and `rn.mode` resets to `customer`.
- Admin button is independent of `rn.mode`; Exit admin returns to the last mode's dashboard.
- Signed-in redirect on `/`: add `apps/web/proxy.ts` with `clerkMiddleware()` (check current Clerk v7 + Next 16 docs for the exact file name and matcher), then in `app/page.tsx` use `auth()`; signed-in → render a tiny client redirector that reads `rn.mode` (localStorage is client-only). Signed-out → landing, server-rendered.

## 11. Host application flow
States and screens at `/host/apply`:
| State | Screen |
|---|---|
| NONE | Intro ("Anyone can host…") + form |
| Just submitted | Success panel with exactly **The All Mighty Admin will see your wishes soon!** + "Back to dashboard" |
| PENDING | Status card: "Application under review", submitted date, summary of answers. No edit (409 server-side). |
| REJECTED | Status card with the admin's reason (`verificationNotes`) and **Re-apply** → form pre-filled with previous answers |
| VERIFIED | redirect to `/host` |

Form fields (grouped, one column on phone):
1. What will you host? — multi-select chips: Space / Venue / Activity / Skill or class / Experience (≥1).
2. Short bio — textarea, counter `0/600`.
3. City + Area — text inputs; reuse `GET /locations/search` suggestions if convenient.
4. Phone — pre-filled from profile.
5. ID or photo — optional upload via presign (§9.1), preview, replace. If a re-application has an existing document, it remains attached unless replaced. Privacy line: "Only admins can see this."
6. Submit (disabled while uploading). Inline field errors from the API `details`.

Admin side (`/admin/hosts/[id]`): applicant, hosting types, bio, city/area, phone, document (signed link), history; **Approve** / **Reject** (note required, shown to the user). Both write audit rows and notify the user (existing notification code).

## 12. Fun fact card (optional, last phase)
- No database, no API. `apps/web/lib/fun-facts.ts` exports `{ id, areaKeys[], en, bn }[]` and a small list of area centroids `{ key, lat, lng }` for the areas you want.
- Pick area: nearest centroid within 8 km of the map position (user location or Dhaka). No match → generic Bangladesh facts. Choose one fact per day per area (`dayOfYear % facts.length`) so it doesn't change on every refresh.
- Card: title "Fun fact" / "মজার তথ্য", one sentence, a small "Another one" text button. Shown on customer and host dashboards only (admin: skip unless trivial).
- Facts must be accurate and short; Pranto reviews the list before release. Starter set (verify wording):
  - Dhaka: "Dhaka is often called the City of Mosques." / "ঢাকাকে প্রায়ই মসজিদের শহর বলা হয়।"
  - Dhaka: "Dhaka is known worldwide for its colourful rickshaws." / "রঙিন রিকশার জন্য ঢাকা সারা বিশ্বে পরিচিত।"
  - Cox's Bazar: "Cox's Bazar has one of the longest natural sea beaches in the world." / "কক্সবাজারে রয়েছে বিশ্বের দীর্ঘতম প্রাকৃতিক সমুদ্রসৈকতগুলোর একটি।"
  - Sylhet: "Sylhet is famous for its rolling tea gardens." / "চা-বাগানের জন্য সিলেট বিখ্যাত।"
  - Khulna: "The Sundarbans, home of the Royal Bengal Tiger, is the world's largest mangrove forest." / "রয়েল বেঙ্গল টাইগারের আবাস সুন্দরবন বিশ্বের বৃহত্তম ম্যানগ্রোভ বন।"
  - Generic: "Bangladesh has around 700 rivers." / "বাংলাদেশে প্রায় ৭০০ নদী আছে।"
- If any of this adds friction, drop the card; nothing else depends on it.

## 13. Copy deck (EN / BN)
Keys live in `apps/web/lib/i18n/{en,bn}.ts`. Bangla is natural, not literal (brand rule).

### 13.1 Brand
| Key | EN | BN |
|---|---|---|
| brand.tagline | Find a place. Live an experience. | একটা জায়গা খুঁজুন, নতুন অভিজ্ঞতায় হারিয়ে যান। |
| brand.core | More than a place to stay. A world to experience. | থাকার জায়গার বাইরেও, আবিষ্কারের আছে এক নতুন জগৎ। |

### 13.2 Hero
| Key | EN | BN |
|---|---|---|
| hero.title | Find your place. Discover your next experience. | আপনার পছন্দের জায়গা, আপনার পরবর্তী রোমাঞ্চ! |
| hero.sub | From your next home and weekend getaway to exciting local adventures, unique venues and activities — discover it all in one place. | নতুন বাসা খোঁজা থেকে শুরু করে ঘুরে বেড়ানো, মজার সব আয়োজন, খেলার জায়গা কিংবা নতুন কোনো অভিজ্ঞতা — সবকিছু খুঁজে নিন এক জায়গায়। |
| hero.chips | Homes & Stays · Venues & Spaces · Experiences & Activities | বাসা ও থাকার জায়গা · ভেন্যু ও স্পেস · অভিজ্ঞতা ও আয়োজন |

### 13.3 CTAs
| Key | EN | BN | Target |
|---|---|---|---|
| cta.experiences (hero primary) | Explore Experiences | অভিজ্ঞতা ঘুরে দেখুন | `/listings?type=SHORT_TERM` |
| cta.stay (hero secondary) | Find a Place to Stay | থাকার জায়গা খুঁজুন | `/listings?type=LONG_TERM` |
| cta.venues | Explore Venues | ভেন্যু খুঁজুন | `/listings?propertyType=VENUE` |
| cta.host | Become a Host | হোস্ট হিসেবে যোগ দিন | `/host/apply` (sign-in first) |
| cta.learn | Learn More | আরও জানুন | `/about` |

Note: no Experiences listing type exists yet, so "Explore Experiences" points at short-term activities/venues for now.

### 13.4 What we provide
| Key | EN | BN |
|---|---|---|
| provide.1.title | Rent & Stay | — (keep brand name in English) |
| provide.1.body | Find your next home, a short-term stay or the perfect venue for your special moments. | আপনার নতুন বাসা, ছুটির দিনের থাকার জায়গা কিংবা বিশেষ আয়োজনের জন্য পছন্দের ভেন্যু খুঁজুন। |
| provide.2.title | Play & Explore | — |
| provide.2.body | Discover game zones, sports facilities, recreational spaces and exciting things to do. | গেম জোন, খেলার মাঠ, স্পোর্টস ফ্যাসিলিটি কিংবা অবসর কাটানোর নতুন জায়গা খুঁজে নিন। |
| provide.3.title | Experiences & Adventures | — |
| provide.3.body | Join local hosts and discover street food, hidden gems, nature, wildlife, culture and unforgettable adventures. | স্থানীয় মানুষের সঙ্গে ঘুরে দেখুন শহরের অচেনা গলি, স্ট্রিট ফুড, প্রকৃতি, বন্যপ্রাণী আর সংস্কৃতির নানা গল্প। |

### 13.5 How it makes life easier
| Key | EN | BN |
|---|---|---|
| easier.title | Everything you need to find, do and experience — made easier. | আপনার প্রয়োজন, পছন্দ আর নতুন অভিজ্ঞতা — সবকিছু এখন আরও সহজে। |
| easier.1 | **Discover Everything in One Place** — Explore homes, venues, activities and experiences without jumping between platforms. | **সবকিছু এক জায়গায়** — বাসা, ভেন্যু, খেলাধুলা আর নতুন অভিজ্ঞতা খুঁজুন সহজেই। |
| easier.2 | **Find What Fits You** — Discover opportunities that match your interests, budget and lifestyle. | **নিজের পছন্দমতো খুঁজুন** — বাজেট, প্রয়োজন আর পছন্দ অনুযায়ী বেছে নিন সেরা সুযোগ। |
| easier.3 | **Real People, Real Experiences** — Connect with local hosts and discover unique experiences. | **মানুষের সঙ্গে মানুষের সংযোগ** — স্থানীয় হোস্টদের সঙ্গে পরিচিত হয়ে আবিষ্কার করুন নতুন কিছু। |
| easier.4 | **Become a Host Yourself** — Turn your space, skills, passion or local knowledge into an experience others can enjoy. | **নিজেও হয়ে উঠুন হোস্ট** — আপনার জায়গা, দক্ষতা কিংবা শখকে অন্যদের জন্য সুন্দর অভিজ্ঞতায় রূপ দিন। |

### 13.6 Modes and host
| Key | EN | BN |
|---|---|---|
| mode.toHost | Switch to Host Mode | হোস্ট মোডে যান |
| mode.toCustomer | Switch to Customer Mode | গ্রাহক মোডে ফিরে যান |
| mode.customer | Customer Mode | গ্রাহক মোড |
| mode.host | Host Mode | হোস্ট মোড |
| mode.customer.desc | Discover places, book stays and enjoy experiences. | জায়গা খুঁজুন, থাকার ব্যবস্থা করুন আর উপভোগ করুন নতুন অভিজ্ঞতা। |
| mode.host.desc | Share your space, passion, skills or local knowledge. Create listings and host experiences for others. | আপনার জায়গা, শখ, দক্ষতা বা এলাকার জ্ঞান শেয়ার করুন। লিস্টিং তৈরি করুন আর অন্যদের জন্য আয়োজন করুন নতুন অভিজ্ঞতা। |
| admin.enter / admin.exit | Admin / Exit admin | অ্যাডমিন / অ্যাডমিন থেকে বের হন |
| apply.title | Become a Host | হোস্ট হিসেবে যোগ দিন |
| apply.intro | Hosting isn't just for property owners. Share a space, an activity, a skill or an experience. | হোস্ট হতে বাড়ির মালিক হওয়া লাগে না। জায়গা, আয়োজন, দক্ষতা কিংবা অভিজ্ঞতা — যেকোনো কিছু শেয়ার করুন। |
| apply.submitted | The All Mighty Admin will see your wishes soon! | (keep in English exactly as given; optional BN subline: শিগগিরই আপনার আবেদন দেখা হবে।) |
| apply.pending | Your application is under review. | আপনার আবেদনটি যাচাই করা হচ্ছে। |
| apply.rejected | Your application wasn't approved this time. | এবার আপনার আবেদনটি অনুমোদিত হয়নি। |
| apply.reason | Note from the admin | অ্যাডমিনের মন্তব্য |
| apply.reapply | Re-apply | আবার আবেদন করুন |
| apply.docPrivacy | Only admins can see this. | এটি শুধু অ্যাডমিনরা দেখতে পারবেন। |

Form labels (EN / BN): What will you host? / আপনি কী হোস্ট করবেন? · Space / জায়গা · Venue / ভেন্যু · Activity / আয়োজন · Skill or class / দক্ষতা বা ক্লাস · Experience / অভিজ্ঞতা · Short bio / সংক্ষিপ্ত পরিচিতি · City / শহর · Area / এলাকা · Phone / ফোন · ID or photo (optional) / পরিচয়পত্র বা ছবি (ঐচ্ছিক) · Submit application / আবেদন জমা দিন.

### 13.7 Dashboards (light fun, mostly professional)
| Key | EN | BN |
|---|---|---|
| dash.greet | Hi, {name}! Where to next? | হ্যালো, {name}! এবার কোথায়? |
| dash.host.greet | Welcome back, host {name}. | ফিরে আসার জন্য ধন্যবাদ, হোস্ট {name}। |
| card.saved | Saved places | সেভ করা জায়গা |
| card.unread | Unread notifications | না-পড়া নোটিফিকেশন |
| card.nearby | Nearby now (1 km) | কাছাকাছি (১ কিমি) |
| card.bookings | Upcoming bookings | আসন্ন বুকিং |
| card.messages | Unread messages | না-পড়া মেসেজ |
| card.attention | Listings needing attention | মনোযোগ দরকার এমন লিস্টিং |
| card.live | Live listings | চালু লিস্টিং |
| card.review | Pending review | রিভিউয়ের অপেক্ষায় |
| card.requests | Pending requests | অপেক্ষমাণ অনুরোধ |
| card.today | Today's check-ins & activities | আজকের চেক-ইন ও আয়োজন |
| card.earnings | Earnings this month | এই মাসের আয় |
| card.views | Listing views | লিস্টিং ভিউ |
| card.rating | Rating | রেটিং |
| card.tip | Host tip | হোস্ট টিপস |
| card.soon | Coming soon | শীঘ্রই আসছে |
| card.funfact | Fun fact | মজার তথ্য |
| map.title | Map near you | আপনার কাছের ম্যাপ |
| map.useLocation | Use my location | আমার লোকেশন ব্যবহার করুন |
| map.off | Location is off. Showing Dhaka. | লোকেশন বন্ধ। ঢাকা দেখানো হচ্ছে। |
| map.empty | Nothing listed within 1 km yet. | ১ কিমির মধ্যে এখনো কিছু নেই। |
| map.full | Open full map | পুরো ম্যাপ খুলুন |
| state.error | Something went wrong. | কিছু একটা সমস্যা হয়েছে। |
| state.retry | Try again | আবার চেষ্টা করুন |
| lang.switch | বাংলা | English |

Host tips (EN / BN): "Bright first photos get more clicks." / "উজ্জ্বল প্রথম ছবিতে বেশি ক্লিক পড়ে।" · "Clear house rules mean fewer surprises." / "পরিষ্কার নিয়ম মানেই কম ঝামেলা।" · "Reply fast. Guests love a quick host." / "দ্রুত উত্তর দিন, অতিথিরা দ্রুত হোস্ট পছন্দ করেন।"

### 13.8 Footer and About
- Footer description EN: "Rent & Nest brings people, places and experiences together. Discover homes, venues, activities and unique local adventures — or become a host and share something special with the world."
- BN: "Rent & Nest মানুষ, জায়গা আর অভিজ্ঞতাকে একসঙ্গে যুক্ত করে। খুঁজে নিন নতুন বাসা, পছন্দের ভেন্যু, মজার সব আয়োজন কিংবা স্থানীয় মানুষের সঙ্গে নতুন অভিজ্ঞতা। চাইলে নিজেও হয়ে উঠুন একজন হোস্ট।"
- Link groups: **Explore** (Find a Home, Stays, Venues, Experiences) · **Host** (Become a Host, Host Mode, List Your Space) · **About** (About Us, How It Works → `/about#how`) · **Support** (Contact Us, Help & Support → `mailto:kaziabid.one@gmail.com`). BN group names: ঘুরে দেখুন · হোস্ট · আমাদের সম্পর্কে · সহায়তা.
- © EN "© 2026 Rent & Nest. All rights reserved." / BN "© ২০২৬ Rent & Nest। সর্বস্বত্ব সংরক্ষিত।"
- `/about`: the three paragraphs from Pranto's copy, EN and BN (verbatim):
  - EN 1: "Rent & Nest was created with a simple idea: life should be about more than finding a place to stay."
  - EN 2: "We believe every place has something to offer and every person has something worth sharing. From finding your next home and booking unique venues to exploring hidden corners of a city, enjoying local activities and discovering experiences hosted by passionate people, we bring it all together."
  - EN 3: "Whether you're looking for your next destination or creating an experience for others, Rent & Nest gives you a place to connect, discover and make memories."
  - BN 1: "Rent & Nest-এর ভাবনাটা সহজ — জীবন মানে শুধু থাকার জন্য একটা জায়গা খুঁজে নেওয়া নয়।"
  - BN 2: "প্রতিটি জায়গারই আছে নিজস্ব গল্প, আর প্রত্যেক মানুষেরই আছে কিছু না কিছু শেয়ার করার মতো। নতুন বাসা খোঁজা, পছন্দের ভেন্যু বুক করা, শহরের অচেনা জায়গা ঘুরে দেখা কিংবা নতুন কোনো অভিজ্ঞতার অংশ হওয়া — সবকিছুর সুযোগ তৈরি করাই আমাদের লক্ষ্য।"
  - BN 3: "আপনি নতুন কিছু খুঁজতে আসুন কিংবা নিজের কোনো বিশেষ অভিজ্ঞতা অন্যদের সঙ্গে ভাগ করে নিতে চান, Rent & Nest আপনাকে সেই সুযোগ করে দিতে চায়।"
  - Plus a "How it works" block reusing §13.5.

Brand voice: never sound like a property-only site; never imply only owners can host; avoid corporate phrasing.

## 14. Language (i18n)
- `lib/i18n/en.ts` is the typed source; `bn.ts` must satisfy the same type (missing key = type error).
- Server: read `rn_lang` cookie in `app/layout.tsx`, set `<html lang="en|bn">`, pass the dictionary through a small `I18nProvider`; client hook `useT()`.
- Switch: header button showing the other language ("বাংলা" / "English"); sets cookie (1 year, `SameSite=Lax`) and `router.refresh()`. Present on every page, including auth and admin.
- Fonts (X4, X5): Plus Jakarta Sans + Hind Siliguri via `next/font`; no negative letter-spacing and line-height ≥1.6 when `lang=bn`.
- Numbers/dates: `Intl.NumberFormat`/`DateTimeFormat` with `bn-BD` or `en-BD`; prices keep "৳".
- Scope: header, footer, landing, about, dashboards, cards, map panel, host apply/status, mode and admin buttons, shared states. Existing inner pages (listing detail, search filters, provider forms, admin tables) keep English in this spec; migrate them in a follow-up using the same dictionary.

## 15. Empty, loading and error states (X9)
- Shared `Skeleton`, `EmptyState { title, body, action? }`, `ErrorState { onRetry }`.
- Per-card skeleton; page never shows "Checking your account…" text (G6).
- Landing renders without the API (listings row hides on failure, as today).
- Host apply: upload progress, submit spinner, 409 → refresh status screen.
- Admin queues: empty "All clear. Go have some tea." / "সব কাজ শেষ। এবার এক কাপ চা হয়ে যাক।" (the one joke in admin).

## 16. Accessibility
- WCAG AA contrast; focus ring 2 px Forest with 2 px offset everywhere (X1); Muted text only on White (X2).
- Mode toggle and Admin button are links/buttons, not `role="switch"` (G7).
- Map: keyboard reachable pins with labels; "Skip map" link; map panel has a text alternative (the "Nearby now" card + list in popup).
- Collapsible map uses `<details>`/`aria-expanded`.
- 44 px min tap targets on phones (X10). `aria-live="polite"` for the submitted message and status changes.
- `lang` attribute correct per locale; BN content not in English font.

## 17. Acceptance criteria
**Routing & modes**
- [ ] Signed-out `/` shows the landing; signed-in `/` redirects to `/host` (VERIFIED + `rn.mode=host`) or `/dashboard`.
- [ ] `/about` is public and linked from the footer.
- [ ] Every signed-in user sees the host toggle; non-VERIFIED users land on `/host/apply`; VERIFIED users switch modes and the choice survives reload.
- [ ] Admin button shows only for `ADMIN`; non-admin `/admin` shows a 403 page; API still returns `ADMIN_REQUIRED`.
- [ ] Old `/dashboard/listings` and `/provider/venues*` URLs redirect to `/host/*`.
**Dashboards**
- [ ] Each dashboard shows its cards from §7; "Coming soon" cards are muted, not links.
- [ ] One failing card does not break the page.
- [ ] Host listings and venues share one list layout and status badges with helper text.
**Map**
- [ ] No location prompt on load; "Use my location" works; denied → Dhaka + notice.
- [ ] Only listings within 1 km show; circle drawn; pins show icon + short price; selected pin is Forest/White.
- [ ] Desktop: sticky right panel. Phone: collapsed block under main content, map mounts on open.
**Host application**
- [ ] Form validates per §9.1; document upload goes to private storage; admins are notified.
- [ ] After submit the exact text "The All Mighty Admin will see your wishes soon!" appears.
- [ ] PENDING shows status; REJECTED shows the admin note and Re-apply with pre-filled answers.
- [ ] Approve grants PROVIDER, user can enter Host Mode without signing out (bootstrap refetch on focus/route change).
**Admin**
- [ ] Every admin write creates exactly one `admin_audit_logs` row in the same transaction; audit page filters by admin, action, target and date.
- [ ] No API exists to edit or delete audit rows.
- [ ] Admin frame has no public header/footer.
**Language & a11y**
- [ ] Language switch on every page; all §14 scoped strings change; `<html lang>` updates; BN uses Hind Siliguri.
- [ ] Keyboard-only run through landing → sign-in → dashboard → host apply works with visible focus.
**Engineering**
- [ ] `pnpm -r typecheck`, `pnpm --filter @rent-nest/web lint`, API tests pass; migration applies on a fresh DB and on existing data.

## 18. Test plan
- **API (vitest, same style as `admin/routes.test.ts`):** application GET for NONE/auto-created/PENDING/REJECTED/VERIFIED; POST validation errors; 409 cases; re-apply clears notes; document key prefix check; admin notification created; bootstrap `hostStatus`; audit row per admin action and rollback when the action fails; `/admin/audit` filters + `ADMIN_REQUIRED`; overview `newUsers7d`.
- **Web unit:** mode resolver (status × rn.mode × redirect_url), haversine filter, short price formatter, fun-fact picker (nearest/fallback/day rotation), i18n dictionary type parity.
- **Manual:** desktop 1280 and phone 375 widths; location allowed/denied/timeout; each role (seed a customer, a pending applicant, a rejected applicant, a verified host, an admin via `admin:grant`); EN/BN on every new page; screen reader pass on header and apply form.

## 19. Implementation phases (one PR each)
0. **Recon (no code):** confirm §3 still matches the branch; list files to move.
1. **Shell:** i18n dictionary + provider + switch, fonts, new header/footer/phone sheet, `proxy.ts`, `/about`, admin frame without public chrome. (G1–G9, X1, X2, X4, X5, AD1, AD7)
2. **Landing:** new `/` for signed-out, signed-in redirect, copy deck. (D1, D3, D7, A4)
3. **Customer dashboard:** frame + cards + sections, `/favourites` → `/dashboard/saved`. (D2, D4–D6, F1, A5)
4. **Map panel:** extract map pieces, NearbyMap, pin redesign also applied to `/map`. (M1, M8, X3, X10)
5. **Host backend:** migration, `/host/application*`, bootstrap `hostStatus`, admin provider changes.
6. **Host web:** apply/status pages, mode switching, `/host` frame, move listings + venues, Coming-soon sections. (P1, P2, P4, P8, A6)
7. **Admin:** audit table + writes + endpoint, overview cards, hosts table/detail, team page, Coming-soon nav. (AD2–AD6)
8. **Fun fact (optional):** static list + card. Skip if anything is awkward.
9. **Polish:** states (X9), a11y pass, docs (`progress-tracker.md`, `roles-and-permissions.md` host flow, `database-design.md` new columns/table).

## 20. Out of scope
Bookings, messaging, payments/earnings, reviews, listing view tracking, reports/disputes, category CRUD, content CMS, site settings, Experiences listing type, long-term submit-for-review (audit P3), translating inner pages, mobile app.

## 21. Open questions
1. Should the API also block creating draft venues/listings until the host is VERIFIED? Today anyone can create drafts (auto-creates a PENDING profile). This spec only guards the web.

## 22. Ready-to-paste Claude Code prompt
```
You are working in the Rent & Nest monorepo on branch feature/role-dashboards (create it from feature/admin-dashboard).
Read first: AGENTS.md, apps/web/AGENTS.md, docs/ui-context.md, docs/roles-and-permissions.md,
docs/api-conventions.md, docs/code-standards.md, docs/ui-ux-audit.md, docs/feature-spec/09-admin-dashboard.md,
docs/feature-spec/10-neighbourhood-insights.md and docs/feature-spec/11-role-dashboards-and-landing.md (this task).

Rules:
- Implement spec 11 phase by phase (§19). Start with Phase 0: verify §3 against the code and report any
  differences before changing anything. Then do ONE phase at a time, stop, and summarise what changed,
  what you verified (typecheck, lint, tests) and anything that differs from the spec.
- Work with the existing code; move and re-frame instead of rewriting. Reuse the map code in app/map,
  listing-format, admin-ui, favourites and notifications.
- Do not add features beyond the spec. Cards without an API use the "Coming soon" state (§7.4).
- API is the authority: web guards are UX only. Keep ADMIN/PROVIDER checks server-side.
- Use only the 8 brand colours. No new npm dependencies unless the spec names one; ask first otherwise.
- Copy must come from the i18n dictionary (§13/§14). Use the EN/BN text exactly as written; the
  submitted message must be exactly: The All Mighty Admin will see your wishes soon!
- Prisma: create migrations with `prisma migrate dev --create-only`, show me the SQL, wait for my OK
  before applying. Never edit existing migrations.
- Never open, print or edit any .env file.
- Check current Clerk (v7) and Next.js 16 docs for proxy.ts / clerkMiddleware usage before writing it.
- Ask me only about genuinely undecided points (§21).
```
