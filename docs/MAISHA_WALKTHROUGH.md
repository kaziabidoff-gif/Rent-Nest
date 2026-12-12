# Rent & Nest — Maisha's Walkthrough

**Branch:** `maisha/short-term-venue-listings`
**Last updated:** 2026-12-11
**Status:** Module 1 code is written, type-checked and builds, and its database migration was applied to the shared Neon database on 2026-12-12.

This is a plain-English guide to what exists in the project so far, what Module 1 added, and how to try it in a browser.

---

## 1. The big picture (what was already there)

Rent & Nest is a monorepo with two apps that talk to each other:

| App | Folder | What it is |
|---|---|---|
| API | `apps/api` | An Express server (port 4000). It is the only thing that talks to the database. |
| Website | `apps/web` | A Next.js site (port 3000). It calls the API for all data. |

- **Database:** PostgreSQL hosted on Neon, accessed through Prisma. The shape of every table lives in `apps/api/prisma/schema.prisma`.
- **Login:** Clerk handles sign-up and sign-in. When you sign in, the website sends your Clerk token to `POST /api/v1/auth/bootstrap`, and the API creates (or finds) your row in the `users` table with the `CUSTOMER` role.
- **Before Module 1 the site had:** a landing page, a public listings search page, a listing detail page (always showing "/ month"), sign-in/sign-up, a profile page and a customer dashboard. There was no way for anyone to *create* a listing.

---

## 2. What Module 1 adds

Module 1 lets a signed-in user act as a **provider** and list short-term spaces: resorts, sports turfs, short-stay flats, movie theaters, gaming zones, party halls and private dining spaces. Customers can then see the full details on the public listing page.

### 2.1 Database changes (`apps/api/prisma/schema.prisma`)

**New fields on `ShortTermDetails`** (one row per short-term listing):

| Field | What it means |
|---|---|
| `category` | What kind of space it is: `RESORT`, `SPORTS_TURF`, `SHORT_STAY_FLAT`, `MOVIE_THEATER`, `GAMING_ZONE`, `PARTY_HALL` or `PRIVATE_DINING`. Required. |
| `pricingUnit` | What the listing price is charged per: `HOUR`, `SESSION` or `DAY`. Required. |
| `sessionDurationMinutes` | How long one session is (e.g. 90 minutes). Only used when `pricingUnit` is `SESSION`; otherwise it is cleared. |
| `capacity` | Maximum number of people. **Now required**, and must be greater than 0. |
| `rules` | A list of house rules, e.g. "No smoking". Empty list by default. |
| `cancellationPolicy` | Optional free text describing the cancellation terms. |

These fields already existed and are now used by the form: `durationUnit` (`HOUR`/`DAY`/`NIGHT`), `minimumDuration`, `maximumDuration`, `checkInTime`, `checkOutTime`. `instantBooking` exists but is not used, because booking is out of scope.

**New table `ListingExtraCharge`** (`listing_extra_charges`) holds the optional add-ons of a listing:

| Field | What it means |
|---|---|
| `name` | e.g. "Floodlights", "Cleaning fee" (unique per listing, max 100 chars) |
| `amount` | Money amount in BDT, 2 decimal places, never negative |
| `chargeType` | `FLAT` (once), `PER_HOUR` or `PER_PERSON` |
| `isMandatory` | `true` if every customer must pay it, `false` if it is optional |

**Listing type:** the provider picks a category, and the server sets `Listing.propertyType` from it automatically. Resorts and short-stay flats become `STAY`; everything else becomes `VENUE`.

**The migration file** is `apps/api/prisma/migrations/20261211000000_short_term_venue_listings/migration.sql`. Besides the table and column changes, it:
- adds database safety checks: capacity > 0; maximum duration ≤ 48 hours or ≤ 2 days/nights; minimum ≤ maximum; extra-charge amounts ≥ 0;
- inserts 18 common facilities (Parking, Air conditioning, Wi-Fi, Floodlights, Stage, …) into the `amenities` table so the form has something to choose from. Facilities that already exist are skipped.

> ✅ Applied to Neon on 2026-12-12. The first attempt failed because two demo short-term listings already existed; the migration now fills them in first (demo party hall → `PARTY_HALL`/`HOUR`; demo short stay → `SHORT_STAY_FLAT`/`DAY` with its maximum lowered from 30 to 2 nights) and runs as a single transaction.

### 2.2 API routes (`apps/api/src/listings/`)

| File | Job |
|---|---|
| `validation.ts` | Checks every incoming field and collects *all* problems into one error response |
| `provider-service.ts` | Business rules: provider profile creation, ownership, status changes, saving to the DB |
| `provider-routes.ts` | The `/api/v1/provider/listings` routes (thin: validate → call service → respond) |
| `serializers.ts` | Turns a database listing into the JSON the website receives (one shape for every endpoint) |
| `amenity-routes.ts` | Public list of facilities |
| `errors.ts` | Shared error types and the `{ success: false, error }` response format |
| `routes.ts` | The existing public listing routes, updated |

**Provider routes.** All of them need you to be signed in (a Clerk `Authorization: Bearer <token>` header). Without it they return `401`.

| Method & path | What it does |
|---|---|
| `POST /api/v1/provider/listings/short-term` | Creates a short-term listing. Body has `status` = `DRAFT` (default) or `PENDING_REVIEW`. If you don't have a provider profile yet, one is created automatically (verification status `PENDING`). Returns `201`. |
| `GET /api/v1/provider/listings` | Lists *your own* listings, newest first. Returns an empty list if you have never created one. |
| `GET /api/v1/provider/listings/:id` | Gets one of *your own* listings (used by the edit page). |
| `PATCH /api/v1/provider/listings/:id` | Edits your listing. Send only the fields you want to change; the server merges them with what is stored and re-checks everything. `{ "status": "ARCHIVED" }` archives it. |

**Public routes** (no sign-in needed):

| Method & path | What changed |
|---|---|
| `GET /api/v1/listings` and `GET /api/v1/listings/:id` | Still only return `PUBLISHED` listings. They now also include `shortTermDetails`, `extraCharges`, `amenities` (sorted by name) and **all** images (not just the first). Prices and amounts are numbers, e.g. `2500`. The internal file key (`storageKey`) is never sent. |
| `GET /api/v1/amenities` | New. The list of facilities, for the form's checkboxes. |

**Rules the server enforces (you cannot get around them from the browser):**
- Capacity must be a whole number ≥ 1.
- Maximum booking duration is at most **2 days**: 48 if measured in hours, 2 if in days or nights. Minimum ≤ maximum.
- Session pricing needs a session length (15 minutes to 48 hours), and it cannot be longer than the maximum booking.
- Price > 0, extra charges ≥ 0, both with at most 2 decimal places.
- Title 5–191 chars, description 20–5000 chars, at most 20 rules and 20 extra charges.
- Unknown fields are rejected. You cannot send `providerId`, `propertyType` or `status: "PUBLISHED"`.
- You can only see or edit your own listings. Someone else's listing ID gives `404`, exactly like an ID that does not exist.

**Status workflow for providers:**

```
           save                submit                (admin — future module)
 (new) ──────────▶ DRAFT ────────────▶ PENDING_REVIEW ──────────▶ PUBLISHED / REJECTED
                     ▲   ◀── withdraw ──┘                              │
                     └──────────── edit & resubmit (REJECTED) ◀────────┘
 Any status except ARCHIVED ──archive──▶ ARCHIVED (read-only)
 Editing a PUBLISHED listing ──▶ goes back to PENDING_REVIEW (hidden until re-approved)
```

- Providers can choose only `DRAFT`, `PENDING_REVIEW` or `ARCHIVED`. Nobody can publish their own listing.
- A published listing cannot go back to draft; archive it instead.
- Archived listings cannot be edited.

### 2.3 Website pages (`apps/web/`)

| Page | What it does |
|---|---|
| `/provider/venues` | "Your venues and stays": all your short-term listings with status badge, price and unit, capacity and duration, plus **Edit**, **Archive** (asks for confirmation) and **View live** (only when published). |
| `/provider/venues/new` | The form to create a listing. Buttons: **Save as draft** or **Submit for review**. |
| `/provider/venues/[id]/edit` | The same form, filled in. Buttons: **Save changes** and (for drafts/rejected) **Submit for review**, plus **Archive**. Shows a warning when editing a live listing. |
| `/listings/[id]` | Public detail page. Short-term listings now show the category, the correct price unit (**/ hour**, **/ session**, **/ day**; long-term still shows **/ month**), capacity, booking length, session length, check-in/out times, an extra-charges list (required or optional), facilities, house rules, cancellation policy and a photo gallery. |
| `/listings` | Cards now show the category and the correct price unit. |
| Header | Signed-in users see a **My venues** link. |

Supporting files: `lib/api.ts` holds the types and API calls, `lib/listing-format.ts` the labels and price formatting, `app/components/venues/*` the form, list, editor and archive button, and `app/provider/provider.css` plus `app/listings/[id]/listing-detail.css` the styles (official brand colours only).

If the API returns errors, the form shows each one under the matching field.

---

## 3. Intentionally NOT built (out of scope)

- **Booking and payments:** no "Book now". The detail page says "Online booking is coming soon."
- **Availability / time-slot engine:** no calendars, slots or blocked dates.
- **Admin approval:** no endpoint moves a listing to `PUBLISHED` or `REJECTED`. For testing you must do it by hand (see step 7 below).
- **Image upload (Cloudflare R2):** the form cannot upload photos. The gallery shows images only if rows exist in `listing_media`.
- **Map / latitude–longitude input:** the API accepts coordinates, but the form does not ask for them.
- **Giving the `PROVIDER` role:** a provider *profile* is auto-created, but no role is assigned. That onboarding decision is still open in `docs/roles-and-permissions.md`.

---

## 4. Test it in the browser

### Step 1: Environment files

`apps/api/.env`:
```
DATABASE_URL=postgresql://...      # Neon pooled connection string
DIRECT_URL=postgresql://...        # Neon direct connection string (Prisma CLI needs this)
PORT=4000
CORS_ORIGINS=http://localhost:3000
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```
`apps/web/.env.local`:
```
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...   # same Clerk app as the API
CLERK_SECRET_KEY=sk_test_...
```

### Step 2: Install and generate (from the repo root)
```bash
corepack enable          # once; makes `pnpm` available (otherwise prefix commands with `corepack`)
pnpm install
pnpm --filter @rent-nest/api prisma:generate
```

### Step 3: Check the migration (already applied to the shared Neon database)
```bash
pnpm --filter @rent-nest/api exec prisma migrate status       # should say "Database schema is up to date!"
```
Do **not** run `prisma migrate dev`, `migrate reset` or `db push` from this branch against Neon: the database also has map columns from `features/interactive-map` that this branch doesn't know about yet, and those commands would try to remove them.

### Step 4: Start both apps
```bash
pnpm dev        # API on http://localhost:4000, website on http://localhost:3000
```
Check http://localhost:4000/health/ready, which should say `"database": "connected"`, and http://localhost:4000/api/v1/amenities, which should list the 18 facilities.

### Step 5: Create a venue
1. Open http://localhost:3000, sign in, and click **My venues** in the header.
2. Click **+ New venue**. Try these values: title "Green Field Futsal Turf", category *Sports field / turf*, a 20+ character description, address, city "Dhaka", price `2500`, charged *Per session*, session length `90`, capacity `14`, duration in *Hours*, min `1`, max `4`. Tick *Floodlights* and *Changing rooms*. Add the extra charge "Floodlights", `500`, *Flat fee*, mandatory. Add the rules "No studs" and "No smoking" (one per line).
3. Click **Save as draft**. You return to the list with a "saved as a draft" message and a **Draft** badge.

### Step 6: Try the rules
- Edit the listing, set max to `49` hours and save. The form shows "Maximum duration cannot exceed 2 days (48 hours)."
- Switch the unit to *Days* and max to `3`. The browser blocks it, and the API rejects it too.
- Set capacity to `0`. It is rejected.
- Click **Submit for review**. The badge becomes **Pending review**.

### Step 7: See it on the public page (manual publish, since there is no admin module yet)
1. Run `pnpm --filter @rent-nest/api exec prisma studio` and open the `listings` table.
2. For your listing, set `status` to `PUBLISHED` and `published_at` to now, then save.
3. *(Optional, to see the gallery)* In `listing_media`, add a row: `listing_id` = your listing ID, `storage_key` = any unique text (e.g. `test/turf-1`), `file_url` = a public `https://` image URL, `media_type` = `IMAGE`, `is_primary` = true.
4. Open http://localhost:3000/listings, choose *Short-term stays*, and open your venue. Check the category, **৳2,500 / session**, "Up to 14 people", "1–4 hours", "Session length 1 hr 30 min", the extra charges with "required", the facilities, the rules and the gallery.

### Step 8: Edit a live listing and archive
1. In **My venues**, edit the published listing. A banner warns that saving sends it back for review. Save a change. It goes back to **Pending review** and disappears from public search.
2. Click **Archive** and confirm. The badge becomes **Archived**, and Edit/Archive disappear.

### Step 9: Ownership check (optional)
Sign in as a different user and open `http://localhost:3000/provider/venues/<first user's listing id>/edit`. You should see "Listing unavailable: Listing not found."

---

## 5. Checks run in this session

- `prisma validate` and `prisma generate` passed.
- `pnpm typecheck` passed for API and web.
- `pnpm build` passed for API and web.
- A scripted check of the validator passed: capacity, 48h/2-day cap, session length, min ≤ max, money format, no self-publishing, unknown fields, duplicate charges.
- A local API smoke test without a database: `/health` 200; provider routes 401 without a valid token; bad ID 404; malformed JSON 400 JSON; database down 503 JSON.
- The built website served `/listings/[id]` and all `/provider/venues*` pages.
- The migration was applied to Neon (2026-12-12); the local API then returned the 18 facilities and both demo short-term listings with their new fields.
- A real signed-in browser run (2026-12-12): creating, editing and archiving a venue all worked end to end.

---

## 6. Listing photos (added 2026-12-13)

Listings now show a real cover photo. **`schema.prisma` was not changed:** everything uses the existing `ListingMedia` table (`id`, `listingId`, `storageKey`, `fileUrl`, `mediaType`, `isPrimary`, `displayOrder`).

### 6.1 Which photo is the "cover"?
The cover is the media row with `isPrimary = true` and `mediaType = IMAGE`; if none is marked primary, the first image is used. Videos are never used as a cover. In the code this is `coverImageUrl(media)` in `apps/web/lib/api.ts`. When a listing has no image, cards and the detail page show the green gradient placeholder as before.

The API returns `media` already sorted: primary first, then by `displayOrder`, then oldest first (`apps/api/src/listings/serializers.ts`).

### 6.2 Where photos come from: the `storageKey` prefixes
`storageKey` is unique, so its prefix tells you where a photo came from:

| Prefix | Created by | Notes |
|---|---|---|
| `seed/<listingId>/cover.jpg` | the seed script | Demo photos for the 2 seeded short-term listings |
| `external/<listingId>/cover-<uuid>` | the "Cover photo URL" form field | A link to an image hosted elsewhere |
| `listings/<listingId>/…` | R2 upload (teammate's `features/interactive-map`) | Uploaded files |

### 6.3 Seed script (`apps/api/prisma/seed.ts`, `seed-media.ts`)
- **Module 1 (short-term) only.** Adds one cover photo to each seeded short-term listing: `b1000000-…-0007` (Event Space in Gulshan) and `…-0008` (Furnished Short Stay in Banani). Long-term rental listings belong to Labiba's long-term module, so the seed never touches them; as a safety net it also skips any listing whose `listingType` is not `SHORT_TERM`. Each photo is a high-resolution Unsplash image that was checked to load (HTTP 200, JPEG).
- **Idempotent:** it upserts by `storageKey`, so running it twice changes nothing. If a listing already has another primary photo (for example an upload), the seed photo goes after it instead of replacing it.
- Missing listings are skipped, not created.
- Run with `pnpm --filter @rent-nest/api db:seed`. **Careful:** `apps/api/.env` points at the shared Neon database, so this writes to the team's database.

### 6.4 Cover photo URL on the venue form
- `/provider/venues/new` and `/provider/venues/[id]/edit` have an optional **Cover photo URL** field in Basics, with a live preview.
- The API accepts `coverPhotoUrl` on create and edit. Rules: `https://` only, at most 2048 characters, no spaces, no username/password in the link. Sending an empty value or `null` removes the URL cover.
- The logic is in `apps/api/src/listings/cover-photo.ts`, a small pure function that decides what to do:
  - **No cover yet:** add the URL as the primary photo.
  - **There is already a URL cover:** update its link.
  - **There is an uploaded or seeded cover:** add the URL as the new primary at position 0, un-mark the old one and move the other photos down one. Uploaded files are never overwritten or deleted.
  - **Clearing:** delete only `external/` rows and promote the next photo to primary.
- Changing the cover is a content edit: a published listing goes back to **Pending review**.
- **Design note for the viva:** the teammate's upload design says the server should derive `fileUrl` and never trust client URLs. URL covers are an exception, accepted because the server never downloads the link (only browsers display it), listings are reviewed before publishing, and URL rows are kept separate by their prefix. The team still has to confirm this.

### 6.5 Where photos are shown
- `/listings` and `/dashboard` cards: `ListingPhoto` (`apps/web/app/components/listing-photo.tsx`).
- `/listings/[id]`: the cover is the big hero image, followed by the other images.

### 6.6 Test it
1. (Only with team approval, since it writes to Neon) run `pnpm --filter @rent-nest/api db:seed`. It prints how many photos were seeded and skipped.
2. Open `/listings` and `/dashboard`: the two seeded short-term listings show photos; long-term listings keep the green gradient until they have their own photos.
3. Open `/listings/b1000000-0000-4000-8000-000000000007`: the banquet hall photo is the hero.
4. Edit one of your venues, paste an `https://images.unsplash.com/...` link into **Cover photo URL**, check the preview and save. Its status becomes Pending review (if it was published).
5. Clear the field and save: the placeholder gradient comes back.
6. Try `http://example.com/a.jpg`: the API rejects it with a field error.

### 6.7 Checks run
- `pnpm --filter @rent-nest/api test`: 11/11 passed (new `cover-photo.test.ts`).
- `pnpm typecheck` and `pnpm build`: passed for API and web.
- A read-only check of Neon confirmed the 8 seeded listings exist and have no photos yet.
- 2026-12-13, with approval: the photo seed step was run on the shared Neon database (8 seeded, 0 skipped). A read-only check confirmed one cover photo per seeded listing.
- 2026-12-13, scope change: photos were limited to Module 1 short-term listings. The 6 seed photos on long-term listings (`…-0001` to `…-0006`) were deleted from Neon (uploaded photos untouched), and the seed now covers only `…-0007` and `…-0008`. The cover photo URL field is only on the short-term venue form, and the API accepts it only for short-term listings.
