> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Rent & Nest — Maisha's Module 2 Walkthrough

**Branch:** `maisha/search-filters-favourites` (built on Module 1, `maisha/short-term-venue-listings`)
**Last updated:** 2026-12-12
**Status:** Module 2 code is written. It typechecks, all 70 API tests pass, lint has no errors and the API and web builds pass. It was also checked against the live data in Neon (read-only). The sign-in redirect and signed-in favouriting have not been tested in a browser yet; steps 5–9 of section 7 cover them. No database migration was needed.

This is a plain-English guide to Module 2 (Unified Search, Filters & Favourites): what it adds, how it works, why it was built this way, and how to demo it. Module 1 is explained in `docs/walkthroughs/MAISHA_WALKTHROUGH.md`.

---

## 1. The big picture

Module 2 lets anyone **find** listings, and lets signed-in users **save** them:

1. **One search for everything.** `GET /api/v1/listings` searches long-term homes and short-term stays/venues together. It filters by keyword, place, type, category, price, capacity, bedrooms and facilities, sorts, and returns results one page at a time.
2. **Favourites.** A signed-in user taps a heart on any listing to save it, and sees all saved listings on `/favourites`.
3. **The website uses both.** It has a filter bar with a "More filters" drawer on `/listings`, a working search box and category tiles on `/dashboard`, heart buttons on cards and the detail page, and a "Saved" link in the header.

**Out of scope (deliberately not built):** booking and payment, map-pin logic (the map belongs to `features/interactive-map`; Module 2 only keeps it working), admin moderation, and search history. A `search_history` table exists but is unused.

### How a search flows through the system

```
Browser (/listings?type=SHORT_TERM&category=PARTY_HALL&minCapacity=50&sort=price_asc)
   │  plain HTML GET form: every filter is in the URL
   ▼
Next.js server page  apps/web/app/listings/page.tsx
   │  normalizeSearch() + toQueryString()   (apps/web/lib/listing-search.ts)
   │  searchListings("?type=…")             (apps/web/lib/api.ts)
   ▼
Express  GET /api/v1/listings              (apps/api/src/listings/routes.ts)
   │  service.listPublishedListings(query)  (apps/api/src/listings/service.ts)
   │  parseListingSearch(query)             (apps/api/src/listings/search.ts): validate → where / orderBy / skip / take
   ▼
Prisma → PostgreSQL (Neon):  count(where)  +  findMany(where, orderBy, skip, take)
   ▼
{ success: true, data: [...listings], pagination: { page, limit, total, totalPages } }
```

### How saving a favourite flows

```
Heart button (FavouriteButton) ──► FavouritesProvider.toggle(listing)
   1. heart fills immediately (optimistic)
   2. POST /api/v1/favourites/:listingId   with Bearer token from Clerk
   3a. success → keep the change
   3b. failure → undo the change + show a message ("We could not save …")
Express: requireClerkSession → bootstrapUser(clerkUserId) → favourites service → favorites table
```

---

## 2. Step 1: merging `features/interactive-map` (why and how)

A teammate's branch, `features/interactive-map`, had already added:
- long-term listings;
- photo/video upload to Cloudflare R2;
- the `/map` page;
- location search;
- a mobile app;
- a basic version of listing filters.

Building Module 2 without it would have produced a second, conflicting filter system. So that branch was merged first, in commit `1746031`.

**Results of the merge:**
- The database schema on this branch now matches Neon exactly: `prisma migrate diff` prints an empty migration.
- 9 files conflicted. All were resolved so both people's work is kept.

**Key decisions to be able to explain:**

| Decision | What and why |
|---|---|
| **One listing serializer** | `apps/api/src/listings/serializers.ts` is the only code that turns a database listing into JSON. Prices and coordinates are **numbers** (approved). Public responses show only the **approximate** map coordinates (`publicLatitude/publicLongitude`). The **exact** `latitude/longitude` and `providerId` appear only when the owner asks (`serializeListing(listing, true)`). |
| **Approximate coordinates are shared** | The teammate's coordinate-blurring code (it moves the pin by up to about 200 m) moved to `coordinates.ts`. Short-term listings now use it too, so they can appear on the map. If the exact location doesn't change on an edit, the public pin doesn't move. |
| **Two validators** | The teammate's `validation.ts` (long-term, with tests) is unchanged. Module 1's validator was renamed `short-term-validation.ts`. |
| **One error type** | `ListingServiceError` now lives only in `errors.ts` and can carry field `details`. |
| **One web API client** | `apps/web/lib/api.ts` has a single `ApiError` and a single request helper. `priceUnit` is just another name for `priceSuffix`, so every screen shows prices the same way ("/ month", "/ hour", "/ session", "/ day"). |
| **Seed script fixed** | The demo party hall and short stay in `prisma/seed.ts` now set `category` and `pricingUnit`, and the stay's maximum is 2 nights. This matches what the Module 1 migration wrote, so re-seeding doesn't break the database rules. |
| **Trackers kept in full** | The teammate's progress tracker is kept word for word in its own section of `docs/progress-tracker.md`. |

**Left for the team (documented, not changed):** long-term listings and photo uploads need a *verified provider* account, but short-term venue creation only needs a signed-in user. So venue providers can't upload photos until they are verified.

---

## 3. Step 2: unified search API

### 3.1 Endpoint

`GET /api/v1/listings` is public (no sign-in) and only ever searches **PUBLISHED** listings.

| Parameter | Example | Meaning |
|---|---|---|
| `q` | `q=gulshan` | Keyword. Matches title, description, area **or** city, ignoring upper/lower case. |
| `city` | `city=Dhaka` | City contains this text (case-insensitive). |
| `area` | `area=Banani` | Area/neighbourhood contains this text. |
| `type` | `type=SHORT_TERM` | `LONG_TERM` or `SHORT_TERM`. |
| `category` | `category=PARTY_HALL,SPORTS_TURF` | One or more short-term categories, comma-separated or repeated (`?category=A&category=B`). |
| `propertyType` | `propertyType=VENUE,HALL` | Kept from the map branch; used by the dashboard's Venues tile. |
| `minPrice`, `maxPrice` | `minPrice=1000&maxPrice=20000` | Price range (min ≤ max). |
| `minCapacity` | `minCapacity=50` | At least this many guests (short-term only). |
| `bedrooms` | `bedrooms=3` | At least this many bedrooms (long-term only). |
| `amenities` | `amenities=<id>,<id>` | Facility IDs from `GET /api/v1/amenities`. The listing must have **all** of them (max 10). |
| `sort` | `sort=price_asc` | `newest` (default), `price_asc` or `price_desc`. |
| `page`, `limit` | `page=2&limit=20` | Page number (from 1) and page size (default 20, maximum 50). |
| `north`, `south`, `east`, `west` | (map only) | Map rectangle, kept from the map branch: all four or none. |

**Response:**
```json
{
  "success": true,
  "data": [ { "id": "…", "title": "Event Space in Gulshan", "price": 15000, "shortTermDetails": { "category": "PARTY_HALL", "capacity": 80, … }, … } ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```
This is the format proposed in `docs/api-conventions.md` §11.

**Invalid input** returns `400 VALIDATION_ERROR`, listing every problem at once:
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "One or more filters are invalid.",
  "details": [ { "field": "minCapacity", "message": "Capacity must be a whole number from 1 to 100000." },
               { "field": "sort", "message": "Sort must be one of: newest, price_asc, price_desc." } ] } }
```
An empty value (`?minPrice=`) means "no filter", because empty form fields are sent that way.

### 3.2 How the query is built (`apps/api/src/listings/search.ts`)

`parseListingSearch(query)` is a **pure function**: it never touches the database. That makes every rule easy to unit-test. It returns `{ where, orderBy, page, limit, skip }`.

Example: `?q=hall&type=SHORT_TERM&category=PARTY_HALL&minCapacity=50&amenities=<A>&sort=price_asc&page=2`
```ts
where = {
  status: "PUBLISHED",
  listingType: "SHORT_TERM",
  shortTermDetails: { is: { category: { in: ["PARTY_HALL"] }, capacity: { gte: 50 } } },
  AND: [
    { OR: [ { title: { contains: "hall", mode: "insensitive" } }, …description, area, city… ] },
    { amenities: { some: { amenityId: "<A>" } } },
  ],
}
orderBy = [ { price: "asc" }, { publishedAt: "desc" }, { id: "asc" } ]
skip = 20, take = 20
```

**Design points (good viva answers):**
- **All filters combine with AND.** Inside the keyword, the four text fields combine with OR.
- **Category and capacity share one `shortTermDetails` filter**, so both conditions apply to the same row. Setting either one automatically excludes long-term listings, which have no short-term details.
- **Facilities use AND (must have all)**, with one `some` condition per facility. This is what a customer means by "parking *and* Wi-Fi".
- **Sorting comes from a fixed list.** The client never sends a database column name, which prevents sort and filter injection (api-conventions §11).
- **Pagination uses a stable tie-breaker** (`id`). Two listings with the same price or date can never swap between pages, so nothing is repeated or skipped.
- **Totals:** `count(where)` and `findMany(where)` run in parallel (`Promise.all`); `totalPages = ceil(total / limit)`.
- **Limits:**
  - keyword and city/area text: 100 characters;
  - facilities: 10;
  - page size: 50;
  - page number: 1,000;
  - price: the column's maximum.
- **Mixed units:** prices are compared as stored, so a monthly rent and an hourly venue price are compared as plain numbers. The UI says so and suggests choosing a listing type first.
- **The map still works:** the map now asks for `limit=50`, the same 50 results it got before pagination existed.

### 3.3 Tests

- **`apps/api/src/listings/search.test.ts`** (15 unit tests):
  - defaults;
  - empty fields;
  - keyword OR;
  - city and area;
  - category + capacity combined;
  - repeated parameters;
  - price range;
  - facilities AND;
  - bedrooms;
  - sorting;
  - pagination maths and limits;
  - several errors reported together;
  - an inverted price range;
  - too many facilities or too long a keyword;
  - map bounds.
- **`apps/api/src/listings/routes.test.ts`** (4 new route tests):
  - the pagination format and defaults;
  - page, limit and sort reaching Prisma;
  - the combined filter `where`;
  - invalid filters returning 400 with field details and no database query.

---

## 4. Step 3: favourites API

### 4.1 Database

**No migration was needed.** The `Favorite` model and `favorites` table have existed since the first (baseline) migration:
- columns `id`, `user_id`, `listing_id`, `created_at`;
- a **unique** index on (`user_id`, `listing_id`), so a listing can't be saved twice;
- cascade delete when the user or listing is deleted.

The URL uses the British spelling `favourites`. The database model keeps its existing name, `Favorite`, which avoids a risky rename.

### 4.2 Endpoints (`apps/api/src/favourites/`)

All three need a Clerk session (`Authorization: Bearer <token>`); without one they return `401`.

| Method & path | Success | Notes |
|---|---|---|
| `GET /api/v1/favourites` | `200` `{ data: [{ listingId, savedAt, listing }] }` | Newest first, up to 200. Only **published** listings are returned. A saved row is kept if a listing is later unpublished, so it comes back when the listing is republished. |
| `POST /api/v1/favourites/:listingId` | `201` when newly saved, `200` if already saved | Safe to repeat. Unknown, unpublished or malformed IDs → `404 LISTING_NOT_FOUND`. |
| `DELETE /api/v1/favourites/:listingId` | `200` `{ listingId, saved: false }` | Safe to repeat: deleting something that isn't saved still succeeds. |

### 4.3 Security and design points

- **Who is the user?** `requireClerkSession` verifies the Clerk token. Then `bootstrapUser(clerkUserId)` finds the application user, or creates it on first use. The user ID **always comes from the session, never from the request**, so nobody can read or change someone else's favourites (there is a test for this).
- **Who may save?** Any signed-in user, for now (approved 2026-12-12). `docs/roles-and-permissions.md` says "Customer only", but no roles are assigned yet. This is recorded in the progress tracker.
- **Two clicks at once:** if two requests save the same listing together, the unique index rejects the second insert. The service catches that (Prisma error `P2002`) and returns "already saved" instead of an error.
- **Privacy:** saved listings go through the public serializer, so exact coordinates are never exposed.
- **Testable design:** `createFavouritesRouter(database, authenticate, resolveUser)` takes its dependencies as parameters. The tests use an in-memory fake database without touching Neon or Clerk, the same pattern as the teammate's listings tests.

### 4.4 Tests (`apps/api/src/favourites/routes.test.ts`, 7 tests)

1. Sign-in is required on all three routes (401).
2. GET only returns the session user's published favourites.
3. POST saves a listing (201), saving again returns 200, and the saved listing has a numeric price and no exact coordinates.
4. A `userId` in the request body is ignored.
5. Unpublished, unknown or malformed IDs return 404 (malformed IDs never reach the database).
6. DELETE only removes the user's own favourite and is safe to repeat.
7. User-lookup errors (e.g. 422 `EMAIL_REQUIRED`) are passed through.

---

## 5. Steps 4 & 5: website

| File | What it does |
|---|---|
| `app/listings/page.tsx` + `listings.css` | **Browse page.** The top bar has keyword, city, type and sort. The **More filters** drawer has category checkboxes, a price range, area, minimum guests, minimum bedrooms and facility checkboxes. The drawer shows a badge with the number of active filters and opens automatically when any are set. Also: "N spaces found · page X of Y", Previous/Next links that keep the filters, "Clear all", and a clear message for invalid filters or an API outage. |
| `lib/listing-search.ts` | Converts URL parameters to API parameters. Checkbox values (repeated) and tile links (comma lists) both become comma lists. Page links are built from the same function. |
| `app/components/favourites/favourites-provider.tsx` | Loads the user's favourites **once** when signed in and shares them with every heart and with `/favourites`. Saving and removing update the screen first and roll back on failure, with a short message. The data is cleared on sign-out. |
| `app/components/favourites/favourite-button.tsx` | The heart. Round on cards; with a "Save/Saved" label on the detail page. It reports its saved state to screen readers (`aria-pressed`) and has a descriptive label. If you're signed out it sends you to sign in, then back to the same page. |
| `app/components/listing-card.tsx` | Shared card (browse, dashboard, favourites). The heart sits **beside** the link, not inside it, because a button inside a link is invalid HTML and unreliable for keyboard users. |
| `app/favourites/page.tsx` + `favourites-list.tsx` | **`/favourites` page.** Shows loading, error (with "Try again"), empty ("Explore listings") and grid states. Removing a heart removes the card straight away. Signed-out visitors are redirected to sign in. |
| `app/components/favourites/favourites.css` | Heart, message and favourites-page styles. Brand colours only: an outline heart, filled Forest Green when saved, and a Warm Sand focus ring. |
| `app/listings/[id]/page.tsx` | Detail page: the labelled heart button under the price. |
| `app/components/dashboard.tsx`, `lib/categories.ts` | **Dashboard.** The search sends Location (`q`), Type and Category to `/listings`. All six tiles now open real searches: Homes → long-term; Stays → short-stay flats and resorts; Venues → venue/hall property types; Activities → movie theaters and private dining; Sports → sports turfs; Games → gaming zones. None show "Coming soon" any more. |
| `app/components/auth-status.tsx` | "Saved" link in the header when signed in. |
| `app/layout.tsx` | Wraps the app in `FavouritesProvider` (inside `ClerkProvider`). |

**Why the filters use a plain form and the URL:** results can be shared and bookmarked, the back button works, and search works even before JavaScript loads. The server page does the fetching, and the API does all validation.

**Why favourites are loaded on the client:** the public listing pages look the same for everyone, so they can be cached. Only the hearts depend on who is signed in, and they all read from one shared list. One request serves every card, instead of one request per card.

---

## 6. Things to know (limitations and open points)

- **Mixed price units.** A price range across all types compares monthly rents with hourly or daily prices. The UI warns about this.
- **Keyword search** uses case-insensitive `contains`, which is fine for current data volumes. Faster text search (PostgreSQL trigram indexes) can be added later without changing the API.
- **Favourites list** returns at most 200 items and has no pagination yet.
- **"Sign in to enquire"** on the detail page of long-term listings is a static button from before Module 2. It shows even when you are signed in, so use the header (Sign in vs. your name) to tell whether you are signed in.
- **Mobile app:** its category list wasn't changed and still shows the old "Coming soon" tiles. It has no hearts yet; its Saved tab is still a placeholder.
- **Roles:** favourites aren't limited to customers yet (see §4.3), and the provider-verification rule for photos differs between listing types (see §2).
- **Search history** is not recorded.

---

## 7. Demo / test in the browser

Use the same environment files as Module 1 (see `docs/walkthroughs/MAISHA_WALKTHROUGH.md`, section 4, step 1). No migration is needed for Module 2.

### Step 1: Start the apps (from the repo root)
```bash
corepack pnpm install
corepack pnpm --filter @rent-nest/api prisma:generate
corepack pnpm --filter @rent-nest/api dev     # API on http://localhost:4000
corepack pnpm --filter @rent-nest/web dev     # website on http://localhost:3000
```
> ⚠️ Do **not** run `prisma migrate dev`, `migrate reset` or `db push` against the shared Neon database.

### Step 2: Search API in the browser address bar
- `http://localhost:4000/api/v1/listings?limit=2&page=2` shows 2 results and `pagination.page: 2`.
- `…/listings?sort=price_desc&limit=3` returns the most expensive first.
- `…/listings?category=PARTY_HALL&minCapacity=50` returns the Gulshan event space (capacity 80). Change it to `minCapacity=100` and you get 0 results.
- `…/listings?sort=rating&minCapacity=0` returns `400` with two field messages.

### Step 3: Browse page filters (no sign-in needed)
1. Open `/listings`, type `banani` and press **Search**. Only the Banani short stay is shown, and the URL contains `q=banani`.
2. Open **More filters**, tick **Party hall**, set **Guests (at least)** to `50`, then **Apply filters**. The drawer badge shows **2**, and the result is "1 space found".
3. Change **Sort** to *Price: low to high*. The order changes and the URL contains `sort=price_asc`.
4. Copy the URL into a new tab: the same results and filters appear.
5. Click **Clear all**.
6. Optional: edit the URL to `?minCapacity=0`. The page shows "Some filters are not valid" and the reason.

### Step 4: Dashboard search and tiles (sign in first)
1. On `/dashboard`, choose Type *Short-term stays & venues* and Category *Party hall*, then **Search**. You land on `/listings` with those filters applied.
2. Click the **Sports** tile. It opens `/listings?category=SPORTS_TURF`; this is empty until a turf is published.

### Step 5: Hearts while signed out
1. Sign out and open `/listings`.
2. Click a heart. You go to sign-in, and after signing in you return to `/listings`.

### Step 6: Save and un-save (signed in)
1. Click the heart on "Event Space in Gulshan". It fills immediately.
2. Reload the page: it stays filled, because the save was stored in the database.
3. Open the listing. The detail page shows **Saved**; click it to un-save, and the card's heart is empty again.

### Step 7: The `/favourites` page
1. Save two listings, then click **Saved** in the header. Both appear, newest first.
2. Click a heart on this page. The card disappears straight away.
3. Remove all of them. You see "Nothing saved yet" with an **Explore listings** button.

### Step 8: Failure handling (optional)
1. Stop the API, then click a heart.
2. The heart flips, then flips back, and a message says "We could not save …".
3. `/favourites` shows the error panel with **Try again**.

### Step 9: Privacy check (optional, two accounts)
1. Save a listing with account A.
2. Sign in as account B and open `/favourites`. It is empty: favourites belong to the signed-in user only.

---

## 8. Likely viva questions (short answers)

- **Why one endpoint instead of separate search endpoints?** One search for both listing types: the same filters, pagination and response format everywhere (web, map and mobile), with one place to test and secure.
- **How do you prevent injection through sorting?** `sort` is checked against a fixed list (`newest`, `price_asc`, `price_desc`); column names never come from the client. All filter values are validated and passed to Prisma as parameters.
- **How is a user prevented from editing someone else's favourites?** The user ID is taken from the verified Clerk session (`requireClerkSession` → `bootstrapUser`), never from the URL or body. Every query includes `userId`. There is a test for this.
- **What if the same listing is saved twice at once?** The unique (`user_id`, `listing_id`) index blocks the duplicate. The service treats the error as "already saved", so POST is safe to repeat.
- **What is optimistic UI, and what happens on failure?** The heart changes before the server answers. On failure it is rolled back and a message is shown.
- **Why is exact location hidden?** Safety: public responses only carry approximate coordinates (up to about 200 m away). Exact coordinates go only to the listing's owner.
- **How does pagination stay consistent?** Sorting always ends with `id`, so the order is fully determined. `total` comes from `count` with the same `where`.
- **Can a signed-out visitor (or a different user) see someone's saved hearts?** No. The favourites list in the browser is tagged with the Clerk user ID that loaded it. A heart only shows "Saved" when that ID matches the user signed in right now and the list has finished loading. Signed out, it is always the outlined "Save" button, and clicking it goes to sign-in (fixed 2026-12-12 after browser testing).
- **Why didn't Module 2 need a migration?** The `favorites` table already existed in the baseline schema, and search only reads existing columns.

---

## 9. Checks run (2026-12-12)

- `pnpm typecheck`: passed (API, web, mobile).
- `pnpm --filter @rent-nest/api test`: **70/70 passed**. That is 44 existing tests, plus 15 search unit tests, 4 search route tests and 7 favourites route tests.
- `pnpm lint`: 0 errors. The 6 warnings are the existing `<img>` warnings from the media/map code.
- `pnpm build`: passed (API and web); the routes include `/favourites`, `/listings` and `/listings/[id]`.
- **Live, read-only checks against Neon** (built API on a local port, then stopped):
  - The default search returned 8 listings and `pagination.total` 8.
  - `limit=2&page=2` returned page 2 of 4.
  - `sort=price_desc` put 45000 first.
  - `category=PARTY_HALL&minCapacity=50` found the party hall; `minCapacity=100` found none.
  - `q=banani` found the short stay.
  - `type=LONG_TERM&bedrooms=3&maxPrice=40000` found 1 listing.
  - Invalid filters returned 400 with details.
  - Map bounds with `limit=50` worked.
  - No public result contained exact coordinates.
  - All favourites routes returned 401 without a token.
- **Rendered pages (local dev server):**
  - `/listings` with category, capacity and sort filters showed "1 space found", the drawer badge "2", the pre-ticked checkbox and the heart button.
  - An invalid sort showed the validation message.
  - `/favourites`, `/dashboard` and the detail page (with the labelled heart) returned 200.
- **Not yet done:** the sign-in redirect from a heart and saving/un-saving with a real Clerk session in the browser (steps 5–9 above).
- **Mobile:** the Explore tab still reads `data` from `GET /api/v1/listings`, which now holds the first 20 results (previously up to 50).

---

## 10. Listing photos merged from Module 1 (2026-12-13)

Module 1 gained listing photos on `maisha/short-term-venue-listings` (commit `3903d69`); that branch was then merged into this one. The full explanation (storageKey prefixes, seed script, cover photo URL rules) is in `docs/walkthroughs/MAISHA_WALKTHROUGH.md` §6. What matters for Module 2:

### 10.1 How the merge was resolved
| File | Resolution |
|---|---|
| `apps/api/prisma/seed.ts` | Both branches added this file. Kept the teammate's full demo seed and added a final step that calls `seedListingMedia(prisma)` from `seed-media.ts`, so one `db:seed` run creates the demo listings and their cover photos. |
| `apps/api/src/listings/validation.ts` | Kept the teammate's long-term validator unchanged. The `coverPhotoUrl` parsing was applied to `short-term-validation.ts` (Module 1's validator after the rename), and `cover-photo.test.ts` imports that file. |
| `apps/api/src/listings/serializers.ts` | Media order is now `isPrimary` first, then `displayOrder`, then `createdAt`. Safe for the teammate's gallery and media manager, which sort by `displayOrder` themselves. |
| `apps/web/lib/api.ts` | Both branches had an identical `coverImageUrl`; one copy kept. |
| `/listings`, `/dashboard`, `/listings/[id]` | Kept the Module 2 versions. They already show covers through the shared `ListingCard` → `ListingCover` and the teammate's `ListingGallery`. Module 1's `ListingPhoto` component was removed on this branch because nothing uses it. |
| `docs/progress-tracker.md` | Kept every Module 2 line; added the photo lines. |

### 10.2 Where photos appear on this branch
- **Cards** on `/listings`, `/dashboard` and `/favourites`: `apps/web/app/components/listing-card.tsx` → `ListingCover` (`apps/web/components/listings/listing-cover.tsx`). Same rule: primary image, else the first image, else the gradient with the category label.
- **Detail page:** the teammate's `ListingGallery`.
- **Map** popups and thumbnails use the same `coverImageUrl`.
- Search results and saved favourites go through the same serializer, so they carry `media` with the cover first.

### 10.3 Test it
1. (Only with team approval, since it writes to Neon) run `pnpm --filter @rent-nest/api db:seed`.
2. `/listings`: the two seeded short-term listings show photos. Filter to **Stays** or **Venues**: the Banani stay and Gulshan event space show their photos. Long-term listings keep the green gradient unless they have their own uploaded photos.
3. Save a listing with the heart, then open `/favourites`: the saved card shows the same photo.
4. On `/provider/venues/[id]/edit`, set a **Cover photo URL** and save; after review/publish the new photo appears on the cards.

### 10.4 Checks run on the merged branch (2026-12-13)
- `pnpm --filter @rent-nest/api test`: 81/81 passed (70 earlier + 11 cover photo tests).
- `pnpm typecheck`: passed (API, web, mobile).
- `pnpm lint`: 0 errors, the same 6 `<img>` warnings as before.
- `pnpm build`: passed (API and web).
- Not done yet: running the seed (waits for approval) and looking at the photos in a browser.

### 10.5 Scope: short-term listings only (2026-12-13)
- Photo seeding and the cover photo URL are **Module 1 (short-term) only**. Long-term rental listings belong to Labiba's long-term listings module.
- The seed covers only `b1000000-…-0007` (Event Space in Gulshan) and `…-0008` (Furnished Short Stay in Banani), and skips any listing that is not `SHORT_TERM`. The 6 seed photos that had been added to long-term listings were deleted from Neon; Labiba's uploaded photos were not touched.
- The cover photo URL field is only on the short-term venue form (`/provider/venues/...`). The long-term form on `/dashboard/listings` is unchanged and keeps its own upload manager. The API accepts `coverPhotoUrl` only on the short-term create and edit routes.
- Cards stay generic: `ListingCard` → `ListingCover` shows a cover for any listing that has `media`, so long-term listings get photos automatically once Labiba's uploads exist.
