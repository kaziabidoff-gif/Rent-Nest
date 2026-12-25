> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# 06 — Neighbourhood Insights & Nearby Facilities Specification

**Project:** Rent & Nest  
**Feature:** Neighbourhood Insights (nearby places within 1 km, with distance and walking time)  
**Platform:** API (Express) + Web (Next.js). Mobile (Expo) is a later consumer of the same API; see section 16.  
**Status:** Product decisions confirmed; category list and tuning values are recommended defaults, marked as such  
**Last updated:** 2026-12-12  
**Builds on:** `05-interactive-map-web.md` (section 9, Nearby facilities). Where this file and section 9 differ, this file wins for facilities.

---

## 1. Purpose

Neighbourhood Insights answers: "What is around this property, and how far is it?"

It has two surfaces that share one backend engine:

1. **Listing page:** a card that summarises the places within 1 km of a listing, by category, each with distance in metres and an estimated walking time in minutes.
2. **Map page:** category toggles and facility markers, connected to listings. Selecting a listing on the map shows its 1 km area and its insights.

Data comes from OpenStreetMap through the Overpass API, fetched and cached by the backend only. The feature is a read-only view over third-party data. It never becomes a source of truth for listings.

## 2. Required context and ground rules

Before implementation, read: `AGENTS.md`, `docs/architecture-context.md`, `docs/api-conventions.md`, `docs/code-standards.md`, `docs/ai-workflow-rules.md`, `docs/ui-context.md`, `05-interactive-map-web.md`, and this file.

Work rules (from `ai-workflow-rules.md`): one feature, one branch (suggested `feature/06-neighbourhood-insights`), small phases with review gates, no unrelated refactors, no push or merge without authorisation, update the member progress tracker at the end of each session.

**Never open, read, print or use any `.env` file.** Use `.env.example` placeholders only.

**Repository reality wins over this document.** Verify everything in section 3 before editing.

## 3. Verified starting point (inspected 2026-12-12)

Two code snapshots exist in the project files. Confirm which one is your working tree.

| Item | `Rent-nest/apps/*` copy | `Archive.zip` (newer) |
|---|---|---|
| Facilities endpoint | `GET /api/v1/map/facilities` defined inline in `apps/api/src/app.ts`; nodes only; categories `healthcare, education, transport, shopping, food, recreation, finance`; bounds up to 1°; `out body`; cap 300; 7-day cache in a plain `Map` | Same endpoint in `apps/api/src/locations/routes.ts` + `service.ts`; same categories; `TtlCache` (7 days, max 500 entries); `rateLimit` 20 req/min |
| Geocoding | `GET /api/v1/locations/search` inline, 24 h cache | In `locations/service.ts`, serialised to 1 req/s, 30 req/min limit |
| Helpers | none | `apps/api/src/lib/ttl-cache.ts`, `apps/api/src/lib/rate-limit.ts` (per-IP fixed window, in memory) |
| Listing routes | `apps/api/src/listings/routes.ts`: `GET /`, `GET /:id`, published only, strips private `latitude`/`longitude`, returns `publicLatitude`/`publicLongitude` as strings | `createListingsRouter` + `service.ts`, `serializeListing(listing, owner)`; tests in `listings/*.test.ts` using `node:test` |
| Web map | `apps/web/app/map/map-search.tsx` (client, dynamic import with `ssr:false` in `map-client.tsx`), no facility layer, "Search this area" exists | Same plus location autocomplete |
| Listing page | `apps/web/app/listings/[id]/page.tsx`, server component, `getListing()` from `apps/web/lib/api.ts` | Adds `ListingGallery`, `priceUnit`, `formatLocation` |
| Web deps | `leaflet`, `react-leaflet@5`; no marker-cluster package; no test runner | same |
| Schema | `Listing.publicLatitude` / `publicLongitude` (`Decimal(10,7)`, nullable, indexed); private `latitude` / `longitude` | same |

Implications:

- **Do not rewrite the existing facilities endpoint from scratch.** Extend it. If `apps/api/src/locations/` and `lib/` are missing in your working tree, port them from the archive first (Phase 0), then proceed.
- The current category ids (`healthcare`, `shopping`, `recreation`) differ from the insight categories in section 5. Section 5.3 defines the migration with backward-compatible aliases.
- The monorepo has no shared package. Keep pure logic (distance, walking time, category config) in the API, which returns the computed values, so web and future mobile never duplicate it.
- API envelope is `{ success, data }` / `{ success: false, error: { code, message } }` per `api-conventions.md` and existing code. Money is not involved here.

## 4. Confirmed decisions

| Area | Decision |
|---|---|
| Radius | 1 km (1000 m) default; radius is a validated parameter (section 8.2) so other radii work later |
| Source | Overpass (OpenStreetMap), backend only |
| Surfaces | Map and listing page, both in this feature |
| Per place | Name, category, distance in metres, estimated walking time in minutes |
| Categories | Seven, shown in section 5; all enabled by default; defined in one config file so they are easy to change |
| Persistence | **No database changes.** In-memory cache only, 7-day TTL, stale-on-failure. DB snapshot or per-listing notes are future work (section 17) |
| Location used | Listing **public** coordinates only. Private `latitude`/`longitude` are never read by this feature |
| Data honesty | Show "Based on OpenStreetMap". Never claim a place is open, verified, rated or currently operating. Absence of a place is not proof it does not exist |
| Names | Optional Bangla name with English fallback (section 12) |
| Reuse | Provider, category config, radius, speed and locale are all configurable (section 16) |

## 5. Categories and OSM tag mapping

### 5.1 Default categories (recommended; unconfirmed, change in config only)

| id | Label (EN) | Label (BN) | OSM tag filters (any match) | Subtype source |
|---|---|---|---|---|
| `food` | Food | খাবার | `amenity=restaurant\|cafe\|fast_food\|food_court`, `shop=bakery\|confectionery` | value of the matching tag |
| `groceries` | Groceries & markets | মুদি ও বাজার | `shop=supermarket\|convenience\|greengrocer\|grocery\|mall\|department_store`, `amenity=marketplace` | value of the matching tag |
| `health` | Pharmacy & hospitals | ফার্মেসি ও হাসপাতাল | `amenity=hospital\|clinic\|pharmacy\|doctors\|dentist`, `shop=chemist` | value of the matching tag |
| `education` | Schools | স্কুল ও শিক্ষা | `amenity=school\|college\|university\|kindergarten` | value of `amenity` |
| `worship` | Worship places | ইবাদতালয় | `amenity=place_of_worship` | `religion=muslim` is labelled "Mosque"; other religions use their own label or "Place of worship" |
| `transport` | Transport | যাতায়াত | `highway=bus_stop`, `amenity=bus_station\|ferry_terminal`, `railway=station\|halt`, `station=subway` | value of the matching tag |
| `finance` | Banks & ATMs | ব্যাংক ও এটিএম | `amenity=bank\|atm` | value of `amenity` |

"Mosques" are the main worship use case for Bangladesh; the filter is `place_of_worship` so mosques are found even where `building=mosque` is the only other tag, and other religions are not hidden.

Optional extra, defined in config but **disabled** by default (`active: false`): `recreation` (`leisure=park|playground|fitness_centre`). It exists so the previous map category is not lost; switch it on in config if wanted.

### 5.2 Single source of truth

Create one backend-owned file, for example `apps/api/src/neighbourhood/categories.ts`:

```ts
export type InsightCategoryId = "food" | "groceries" | "health" | "education" | "worship" | "transport" | "finance";

export type InsightCategoryConfig = {
  id: InsightCategoryId;
  label: { en: string; bn: string };
  active: boolean;            // false = ignored by API, hidden in UI
  order: number;              // display order
  filters: ReadonlyArray<{ key: string; values: readonly string[] }>; // OSM key + allowed values
  subtypeLabel(tags: Record<string, string>): { en: string; bn: string | null };
  maxPerListing: number;      // cap of places returned per category in a listing response
};
```

Rules:

- Tag strings live only in this file. Route handlers, web components and tests import ids, never raw tags.
- Overpass filter text is **generated** from `filters` with values checked against `^[a-z_]+$` at module load. User input never reaches the query string.
- The web client receives labels and the ordered category list from the API (`GET /api/v1/neighbourhood/categories`, section 7.4) so adding a category needs no web or mobile release. A static fallback list in the web app is acceptable only for first paint.
- An element is assigned to the **first** matching category by `order`. An element is returned once even if it matches several filters.

### 5.3 Backward compatibility with the existing facilities endpoint

Accept the old ids as aliases for one release and map them silently:

| Old id | New id |
|---|---|
| `healthcare` | `health` |
| `shopping` | `groceries` |
| `food`, `education`, `transport`, `finance` | unchanged |
| `recreation` | `recreation` only when that category is `active`; otherwise ignored |

New code and the web client must send only new ids. Remove the alias table after the web map is migrated (track in the progress tracker).

## 6. Calculation rules

All numbers are computed on the server so every client shows identical values.

### 6.1 Distance (haversine)

Straight-line great-circle distance from the listing's **public** point to the place.

```ts
const R = 6_371_000; // metres
function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
```

- Return `distanceMeters` as an integer (rounded to the nearest metre).
- Drop any place whose distance is greater than the requested radius (the Overpass `around` filter measures to the element's geometry, while the returned point may be a centre).
- The listing point is an approximate public location, so the UI prefixes distance and time with "~" and the card footer says "Measured from the listing's approximate location."

### 6.2 Walking time (estimate)

Assumptions, all in one config object (`apps/api/src/neighbourhood/travel.ts`):

| Setting | Default | Meaning |
|---|---|---|
| `WALKING_SPEED_M_PER_MIN` | 80 | about 4.8 km/h, a normal adult pace |
| `ROUTE_FACTOR` | 1.25 | streets are longer than a straight line; applied to distance only for time |

```ts
walkingMinutes = Math.max(1, Math.ceil((distanceMeters * ROUTE_FACTOR) / WALKING_SPEED_M_PER_MIN));
```

Example: 400 m gives `ceil(400 × 1.25 / 80)` = 7 min; 1000 m gives 16 min.

- It is **an estimate, not routing.** UI text: "~7 min walk". Footer or tooltip: "Walking times are estimates at about 5 km/h and do not use real routes."
- No traffic, roads, crossings or terrain. Do not call a routing provider.
- Response field is `walkingMinutes`. Future modes add sibling fields (`cyclingMinutes`) driven by the same config; do not rename the existing field.

### 6.3 Sorting and caps

- Within a category, sort by `distanceMeters` ascending, then by name, then by id (stable).
- Keep at most `maxPerListing` per category (default 15) and 150 places overall in one listing response.
- Also return `counts[categoryId]` = the number found before capping, and `nearestMeters[categoryId]`, so the UI can say "12 nearby" while showing the nearest 15 at most.

## 7. API contracts

All routes are under `/api/v1`, public (no auth), read-only, rate limited, using the standard envelope. Reuse the existing `rateLimit` and `TtlCache` helpers.

### 7.1 Listing insights (new)

`GET /api/v1/listings/:id/insights`

| Param | Default | Rule |
|---|---|---|
| `radius` | `1000` | integer metres; allow only values in `INSIGHT_RADII` = `[500, 1000, 2000]` (config). Anything else: 400 `INVALID_RADIUS` |
| `categories` | all active | comma-separated new ids; unknown id: 400 `INVALID_CATEGORY` |

Behaviour:

1. Validate `:id` (UUID, same check as `GET /listings/:id`).
2. Load the listing with the same rule as the public detail route: `status = PUBLISHED`, not archived. Otherwise 404 `LISTING_NOT_FOUND`. Select only `id`, `publicLatitude`, `publicLongitude`. **Never select private `latitude`/`longitude`.**
3. If either public coordinate is null: return 200 with `status: "no_location"` and empty categories (no fake coordinates, no guess from city).
4. Otherwise call the insights service (section 9) and return 200.
5. Upstream failure with no usable cache: 503 `INSIGHTS_UNAVAILABLE`.

Success response:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "listingId": "uuid",
    "radiusMeters": 1000,
    "origin": { "latitude": 23.7931, "longitude": 90.4069, "approximate": true },
    "travel": { "mode": "walking", "speedMetersPerMinute": 80, "routeFactor": 1.25, "isEstimate": true },
    "categories": [
      {
        "id": "food",
        "label": "Food",
        "labelBn": "খাবার",
        "count": 23,
        "nearestMeters": 120,
        "places": [
          {
            "id": "node/123456",
            "name": "Star Cafe",
            "nameBn": "স্টার ক্যাফে",
            "category": "food",
            "subtype": "cafe",
            "subtypeLabel": "Cafe",
            "latitude": 23.7935,
            "longitude": 90.4072,
            "distanceMeters": 120,
            "walkingMinutes": 2,
            "address": "Road 11"
          }
        ]
      }
    ],
    "source": { "name": "OpenStreetMap", "attribution": "© OpenStreetMap contributors", "note": "Based on OpenStreetMap. Data may be incomplete or out of date." },
    "fetchedAt": "2026-12-12T10:00:00.000Z",
    "stale": false
  }
}
```

Field rules:

- `categories` always lists every requested active category in `order`, with `places: []` and `count: 0` when none were found, so the UI can render "None found in OpenStreetMap" per category.
- `id` is `"<osmType>/<osmId>"` (`node`, `way`, `relation`); avoids collisions between types.
- `name`: `name:en`, else `name`, else `null`. `nameBn`: `name:bn` or `null`. The UI builds the "Unnamed ..." text from `subtypeLabel`; the API does not invent names.
- `address`: `addr:street` (with `addr:housenumber` if present) or `null`. Never combine into a claim of full address.
- `stale: true` when the data is older than the TTL and was served because the refresh failed.
- Do **not** include opening hours, phone, website, ratings, or any OSM tag not listed above.

### 7.2 Map facilities by bounds (extend existing)

`GET /api/v1/map/facilities?north&south&east&west&categories=food,health[&originLat&originLng]`

Keep the existing path and envelope; change as follows.

| Param | Rule |
|---|---|
| `north,south,east,west` | numbers in valid ranges, `north > south`, `east > west`. **Lower the span cap** from 1° to `MAP_FACILITY_MAX_SPAN_DEG` (default `0.1°`, about 11 km), configurable. Larger: 400 `INVALID_BOUNDS` |
| `categories` | comma-separated new ids (aliases per 5.3). Empty or missing means no query and an empty list (existing behaviour); unknown id: 400 `INVALID_CATEGORY` |
| `originLat`, `originLng` | optional pair. When present, each item gets `distanceMeters` and `walkingMinutes` from that origin (used when a listing is selected on the map). One without the other: 400 |

Response (existing fields kept, new fields additive):

```json
{
  "success": true,
  "data": {
    "items": [
      { "id": "node/123", "source": "openstreetmap", "sourceId": "123", "name": "Star Cafe", "nameBn": null, "category": "food", "subtype": "cafe", "subtypeLabel": "Cafe", "latitude": 23.79, "longitude": 90.41, "address": null, "distanceMeters": null, "walkingMinutes": null }
    ],
    "truncated": false,
    "attribution": "© OpenStreetMap contributors",
    "fetchedAt": "2026-12-12T10:00:00.000Z",
    "stale": false
  }
}
```

Notes: `id` changes from the bare number to `"<type>/<id>"`; `sourceId` keeps the bare number. Update the web client in the same change. `truncated: true` when the cap (500) was hit; the UI then asks the user to zoom in.

### 7.3 Errors

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_BOUNDS`, `INVALID_RADIUS`, `INVALID_CATEGORY`, `INVALID_ORIGIN`, `INVALID_LISTING_ID` | validation |
| 404 | `LISTING_NOT_FOUND` | not published or missing |
| 429 | `RATE_LIMITED` | rate limit, with `Retry-After` |
| 503 | `INSIGHTS_UNAVAILABLE`, `FACILITIES_UNAVAILABLE` | Overpass down, timed out, invalid, and no stale cache |

Never return raw upstream messages, stack traces or Overpass text. Log `code`, upstream HTTP status and duration server side. Do not log listing coordinates beyond what the listing id already identifies.

### 7.4 Category catalogue (new, tiny)

`GET /api/v1/neighbourhood/categories` returns `[{ id, label, labelBn, order, defaultEnabled }]` for active categories. Cacheable with `Cache-Control: public, max-age=3600`. This is what lets mobile and web share the list.

## 8. Overpass query shape

### 8.1 Around-point query (listing insights)

Built by a function, never by concatenating user strings:

```
[out:json][timeout:20][maxsize:33554432];
(
  nwr["amenity"~"^(restaurant|cafe|fast_food|food_court)$"](around:1000,23.7931000,90.4069000);
  nwr["shop"~"^(bakery|confectionery)$"](around:1000,23.7931000,90.4069000);
  ... one nwr line per filter of every requested category ...
);
out center tags 600;
```

- `nwr` covers nodes, ways (buildings) and relations; `out center` gives a representative point for ways and relations. Many Bangladeshi hospitals, schools and markets are mapped as buildings, so node-only queries (current code) miss them.
- `out center tags` returns only what is needed. Do not use `out body`/`out geom`.
- Coordinates are formatted with `toFixed(7)` from validated numbers. Radius comes from the whitelist.
- Send as `application/x-www-form-urlencoded` body `data=<query>` via `POST`.
- Always request **all active categories in one query** for a listing (the whole result is cached once and filtered per request), unless the categories config has been narrowed.

### 8.2 Bounds query (map)

Same filters, with `(south,west,north,east)` instead of `around`. Use the snapped bounds from section 9.2.

### 8.3 Result handling

1. Reject elements without finite lat/lon (or `center`).
2. Assign category and subtype through the config matcher (section 5.2); drop unmatched.
3. De-duplicate by `type/id`.
4. Normalise tag text: trim, collapse whitespace, cap names at 120 and addresses at 160 characters. Treat all values as untrusted text; the UI renders text only, never HTML.
5. Compute distance and walking time (section 6) when an origin exists.

### 8.4 Provider etiquette

- `OVERPASS_URL` (default `https://overpass-api.de/api/interpreter`) in `.env.example`; optional ordered fallback list `OVERPASS_FALLBACK_URLS`.
- Send a descriptive `User-Agent` from `OVERPASS_USER_AGENT` (fall back to the existing `GEOCODING_USER_AGENT`, then `RentAndNest/1.0`). Do not put personal emails in the code.
- Timeout 20 s client side; at most 2 concurrent Overpass requests per API process (queue the rest, fail fast beyond a small queue); one retry on 429/504 with a 1.5 s backoff.
- The public Overpass servers are shared and rate limited. Before production traffic, check the current usage policy at `https://wiki.openstreetmap.org/wiki/Overpass_API` and decide on a self-hosted or paid instance if usage grows (section 17).

## 9. Caching, stale-on-failure and rate limiting

No database changes. Everything below is process memory.

### 9.1 Cache design

Extend `TtlCache` (or add `lib/stale-cache.ts`) with: `get(key)` returns `{ value, fresh }`; entries live for `freshMs` (7 days = `INSIGHTS_CACHE_TTL_MS`, default 604 800 000) and are **kept for `staleMs` longer** (default 30 days) so they can be served when a refresh fails. Hard cap on entries (default 2 000 for listings, 500 for bounds) with oldest-first eviction.

Algorithm for every upstream-backed read:

1. Fresh hit: return it (`stale: false`).
2. Miss or expired: call Overpass.
3. Success: store, return.
4. Failure and a stale entry exists: return the stale entry with `stale: true` and `fetchedAt` of that entry.
5. Failure and no entry: throw `UpstreamUnavailableError` (route maps to 503).

Also:

- **Single flight:** keep a `Map<key, Promise>` so concurrent requests for the same key share one Overpass call.
- **Do not cache failures** and do not let a failed refresh evict valid data.
- Client-supplied values never set TTLs.

### 9.2 Cache keys

- Listing insights: `ins:v1:<lat4>:<lon4>:<radius>:<categorySetHash>` where `lat4`/`lon4` are the public coordinates rounded to 4 decimals (about 11 m). Cached value is the **raw filtered places list for all active categories**; distance and time are computed per request from the exact origin, which is cheap. Bump `v1` when category config changes.
- Map bounds: snap each bound outward to a 0.01° grid (`floor` for south and west, `ceil` for north and east), then key `fac:v1:<snappedBounds>:<categorySetHash>`. Snapping makes small pans hit the cache; the response is then filtered to the exact requested bounds before returning.

### 9.3 Rate limits (per IP, existing `rateLimit`)

| Route | Default |
|---|---|
| `GET /listings/:id/insights` | 30 per minute |
| `GET /map/facilities` | 20 per minute (existing) |
| `GET /neighbourhood/categories` | 60 per minute |

Cache hits count toward the limit (simple and safe). Values come from config so they can be tuned. Remember `TRUST_PROXY` must be set behind a proxy (already supported in the archive's `app.ts`).

## 10. Web: map

Files (follow the repo layout; split, do not grow `map-search.tsx`):

```
apps/web/app/map/
  map-search.tsx                 existing, minimal edits to mount the new pieces
  facilities/
    use-facilities.ts            fetch, abort stale requests, state (loading/error/stale)
    facility-layer.tsx           markers + clustering
    facility-controls.tsx        category toggles, Hide all / Show all
    facility-popup.tsx           place details
    category-icons.ts            id -> icon + label (visual only)
apps/web/lib/neighbourhood.ts    API client + types for section 7 (reusable)
```

### 10.1 Behaviour

- **Controls:** a panel on the map listing the seven categories as toggle buttons (icon + text label + pressed state; not colour only), a **Hide all / Show all** button, and a loading or error status line. All categories are on by default. State: `enabled: Set<InsightCategoryId>`; "Hide all" empties it and removes the layer without further requests.
- **When to load:** after listings have loaded, only when the layer is active, only at zoom **≥ 14** (config `FACILITY_MIN_ZOOM`). Below that, show "Zoom in to see nearby places" instead of fetching.
- **How to load:** on `moveend`, debounce 500 ms, take the visible bounds, cap the span to `MAP_FACILITY_MAX_SPAN_DEG` (centre on the view), request the enabled categories. Abort the previous request. Toggling a category off filters locally with no request; toggling on requests only if that category was not in the last response.
- **Connected to listings:** when a listing is selected (marker or card), draw a 1 km `Circle` around its **public** point, request facilities with `originLat/originLng` so popups show distance and walking time from that listing, and show a "Neighbourhood" summary in the listing preview ("12 food · 3 health · nearest mosque ~4 min") from the listing insights endpoint. The popup also has a link to the listing page section `#neighbourhood`. With no listing selected, popups show name, category and address only (no distance).
- **Deep link:** `/map?listing=<id>` selects that listing, flies to it at zoom 15, and opens its 1 km area. The listing page links here.
- **Markers:** `L.divIcon` per category with a distinct glyph and an accessible `title`/`aria-label`. Use brand-consistent colours from `ui-context.md` only; do not add new colours.
- **Clustering:** add a cluster library compatible with `react-leaflet@5` and React 19 (check the installed versions; `react-leaflet-cluster` or `leaflet.markercluster` wrapped in a component). Verify it before adding it, then pin the version. Cluster below zoom 16; show individual markers above. Clustering must not cluster listing markers together with facility markers.
- **Popup content:** name (Bangla/English rule in section 12), category label, subtype label, address if present, "~N m · ~M min walk" when an origin exists, and "Source: OpenStreetMap". No "open now", no ratings.
- **Cap:** if `truncated`, show "Many places here. Zoom in to see more."

### 10.2 Map states

| State | UI |
|---|---|
| Not requested (layer off or zoom < 14) | hint text only |
| Loading | small non-blocking spinner in the controls |
| Loaded, zero places | "No places found here in OpenStreetMap. Data may be incomplete." |
| Stale | quiet note "Showing saved data" |
| Error | non-blocking message and a Retry button; keep previously loaded markers; listings keep working |
| 429 | "Too many requests, try again shortly" using `Retry-After` |

## 11. Web: listing page card

Place it in `apps/web/app/listings/[id]/page.tsx` under "What it offers", with `id="neighbourhood"`.

Files:

```
apps/web/components/neighbourhood/
  neighbourhood-card.tsx          server component: fetch + layout
  neighbourhood-categories.tsx    client component: category tabs/accordion
  place-row.tsx                   one place: icon, name, "~120 m · ~2 min walk"
```

Behaviour:

- Fetch `GET /listings/:id/insights` on the server with `next: { revalidate: 3600 }`; wrap in `<Suspense>` with a skeleton so the listing page never waits on Overpass. A failure must not break the page (catch and render the error state).
- Header: "Neighbourhood · within 1 km". Under it a chip row with counts per category (`Food 23`, `Groceries 6` ...). Selecting a chip shows that category's nearest places (default open category: the first with results). Each row: name, subtype, **distance in metres** and **walking minutes**. Show at most 5 rows per category with "Show all N" to expand (the response already holds up to 15).
- Footer: "Based on OpenStreetMap. Data may be incomplete. Times are walking estimates (~5 km/h) from the listing's approximate location." plus the attribution text.
- A "View on map" button linking to `/map?listing=<id>`.
- States: skeleton; `no_location` ("Location not available for this listing"); category with none ("None found in OpenStreetMap"); stale (quiet note); error ("Nearby places could not be loaded" with a reload link). No CTA that implies the data is authoritative.
- Accessibility: chips are buttons with `aria-pressed`; the list is a real `<ul>`; distance and time are plain text (not only icons).
- Add `getListingInsights(id, options)` to `apps/web/lib/neighbourhood.ts`, used by this card and by the map preview.

## 12. Bangla names with English fallback

- The API returns `name` (English-preferred) and `nameBn` when OSM has `name:bn`.
- Display rule given a `locale` (`en` or `bn`; default `en`; the web app has no i18n framework yet, so pass it as a prop and keep the helper pure):
  - `bn`: `nameBn ?? name ?? "<subtypeLabel>"`.
  - `en`: `name ?? nameBn ?? "<subtypeLabel>"`; show `nameBn` as secondary text only if both exist and differ.
- Category labels use `label` / `labelBn`. Other UI strings stay English until the project adopts i18n; keep them in one constants file so they can be translated later.
- Use a font stack that renders Bangla (a Bangla-capable system fallback is enough; do not add a font without approval).

## 13. Security and privacy

- Only **public** listing coordinates are read. Selecting `latitude`/`longitude` (private) anywhere in this feature is a defect. Add a test that fails if the insights response or the DB `select` includes them.
- Distances are measured from the approximate point, never described as exact, so they cannot be used to triangulate the true location. Return only places and rounded numbers; never echo the origin with more than 4 decimals if that is more precise than the stored public value.
- All Overpass calls are server side. The browser never contacts Overpass or sees `OVERPASS_URL`.
- Validate every query parameter with runtime checks (existing validation style; no new library unless the repo already added one). Whitelist categories and radius. Build queries only from numbers and whitelisted tokens.
- Treat OSM tags as untrusted: length caps, render as text, no `dangerouslySetInnerHTML`.
- Rate limit, timeouts, concurrency caps and body-size limits as in sections 8.4 and 9.
- No authentication is required, and no per-user data is stored or logged. Do not log full query strings with coordinates at info level.
- Do not use the feature to show availability, safety, crime or quality claims. Copy review: avoid "safe", "best", "top rated", "open".
- Licence: OSM data is ODbL; show "© OpenStreetMap contributors" wherever places are displayed, linked to `https://www.openstreetmap.org/copyright` on the web.

## 14. Acceptance criteria

### API
- [ ] `GET /listings/:id/insights` returns places within 1000 m for a published listing with public coordinates, grouped by the seven categories in order.
- [ ] Every place has `distanceMeters` (integer) and `walkingMinutes` (integer ≥ 1) matching section 6 for a known fixture.
- [ ] Places beyond the radius are removed; results sorted by distance; caps and `count` correct.
- [ ] Listing with null public coordinates returns `status: "no_location"` and makes **no** Overpass call.
- [ ] Draft, archived or unknown listing returns 404.
- [ ] Invalid radius, category, bounds or origin return the documented 400 codes.
- [ ] `/map/facilities` accepts new category ids and the old aliases, returns ways/relations via `center`, and honours the new span cap.
- [ ] Second identical request within 7 days makes no Overpass call (fresh hit); concurrent identical requests make one call.
- [ ] When Overpass fails and a stale entry exists, the response is 200 with `stale: true`; with no entry it is 503.
- [ ] Rate limiting returns 429 with `Retry-After`.
- [ ] No private coordinate field appears in any response, log line or error.

### Web map
- [ ] All seven categories are on by default; each toggles independently; Hide all removes every facility marker and stops requests.
- [ ] No facility request happens below zoom 14 or while no category is enabled.
- [ ] Panning does not fire a request per frame (debounced, aborted).
- [ ] Markers cluster at lower zoom and separate at higher zoom; listing markers are unaffected.
- [ ] Selecting a listing draws its 1 km circle and popups show distance and walking time from that listing.
- [ ] `/map?listing=<id>` opens the listing area.
- [ ] Facility errors never block listings and never remove already shown markers.

### Listing page
- [ ] The card renders under the listing details without delaying the page (Suspense).
- [ ] Each shown place has distance in metres and walking minutes.
- [ ] Empty, no-location, stale and error states all render correctly.
- [ ] The "Based on OpenStreetMap" note and attribution are always visible; no copy claims open or verified.
- [ ] Bangla name is used when `locale = "bn"` and available; otherwise English.
- [ ] Keyboard and screen-reader usable (buttons, `aria-pressed`, real lists, visible focus).

### Engineering
- [ ] No database migration or Prisma schema change in this feature.
- [ ] Category tags exist only in `categories.ts`.
- [ ] `pnpm` typecheck passes for `apps/api` and `apps/web`; lint passes for `apps/web`; API tests pass.
- [ ] Completion report per `code-standards.md` section 9, and the progress tracker updated.

## 15. Test plan

API (extend the existing `node:test` setup run by `pnpm --filter @rent-nest/api test`; stub `fetch` and the Prisma client as `listings/routes.test.ts` does; **no real Overpass calls in tests**):

1. `haversineMeters`: known pairs (zero distance, about 111 km per degree of latitude, Dhaka sample points) within 0.5%.
2. `walkingMinutes`: 0 m → 1, 80 m → 2 (ceil of 1.25), 400 m → 7, 1000 m → 16, and honours changed config.
3. Query builder: output for each category matches a snapshot; rejects a tag value with illegal characters; contains no user-provided text.
4. Parser: node with lat/lon, way with `center`, element with no coordinates (dropped), multi-match (single category), duplicate ids, oversized names (truncated), `name:bn` and fallback.
5. Category aliases (`healthcare`, `shopping`) and unknown ids.
6. Cache: fresh hit, miss, expiry, stale-on-failure, no data on failure, single flight, eviction at the cap.
7. Routes: success shape, `no_location`, 404, each 400 code, 429, 503, and a privacy test that serialises the whole response and asserts that no private coordinate value or key (`"latitude"` of the listing's private point) appears.
8. Snapped bounds produce the same key for nearby pans and the result is filtered to exact bounds.

Web (no test runner exists; do not add one without approval, run typecheck and lint, then verify manually with the dev server):

- Pure helpers (locale name choice, distance and minute formatting such as "~120 m", "~1.2 km" at 1000 m or more, "~7 min walk") written as small functions so they can be tested when a runner is added.
- Manual script: open a listing page, check the card and states by temporarily pointing `NEXT_PUBLIC_API_URL` at a stub, open `/map`, toggle categories, Hide all, zoom below 14, select a listing, check the circle and popups, block the API to see error and retry, switch to a narrow viewport for the Map/List toggle.
- Report any manual check that could not be run; never claim an unrun check passed.

## 16. Reuse design

The feature is split so each part can be swapped without touching the others.

| Layer | Where | How to reuse |
|---|---|---|
| Category and tag config | `apps/api/src/neighbourhood/categories.ts` | Add or disable a category by editing one entry; clients pick it up from `/neighbourhood/categories` |
| Radius | `INSIGHT_RADII` + `radius` query param | Add 500 or 2000 m views (for example a "Walking distance" selector) with no code change in the engine |
| Travel assumptions | `neighbourhood/travel.ts` | Change speed, route factor, add `cyclingMinutes` |
| Data provider | interface `InsightsProvider { fetchAround(point, radiusM, categories): Promise<RawPlace[]>; fetchBounds(bounds, categories): Promise<RawPlace[]> }` with `OverpassProvider` as the only implementation | Swap in a self-hosted Overpass, a paid POI API, or a database snapshot without touching routes, cache or clients |
| Service | `neighbourhood/service.ts` (`getInsightsAround`, `getFacilitiesInBounds`) | Call from any route: a future search-result "nearby" badge, provider dashboards, mobile |
| Contract | section 7 JSON | Mobile (`apps/mobile`) consumes the same endpoints with its own UI (React Native Paper); only the API client and components are new. Mobile uses `react-native-maps` per the mobile plan; do not import web code |
| Web client | `apps/web/lib/neighbourhood.ts` | Shared by listing card, map preview and any other web page |
| Location input | `{ latitude, longitude }` of the **public** point | Works for any place type that exposes public coordinates, not only listings (for example a venue page or a searched location) |

Naming rule: nothing in the engine mentions "listing" except the route that loads one. The engine takes coordinates.

## 17. Out of scope and future work

Not part of this feature (do not build now):

- Database persistence: a nightly or on-demand snapshot per listing or per grid cell, per-place caching, or provider-curated notes ("walk to the mosque, no main road"). Only consider after measuring Overpass load and cache misses.
- Real routing or traffic (OSRM, Valhalla), cycling or rickshaw times, public-transport timetables.
- Ratings, opening hours, photos, reviews, "verified" badges, paid POI data.
- A shared TypeScript package for types (revisit if mobile needs it).
- A self-hosted Overpass instance or a CDN in front of the API (decide from real traffic).
- Full i18n of UI strings.
- Shared cache across multiple API instances (Redis or similar). In-memory caches and rate limits are per process; accept this for a single instance and document it if the API is scaled out.

## 18. Open questions (truly undecided)

1. **Category list:** the seven defaults in section 5 are a recommendation. Confirm or change them, and decide whether to enable `recreation` (parks, playgrounds, gyms).
2. **Production Overpass hosting:** public `overpass-api.de` is acceptable for development and low traffic. The team must choose before launch whether to keep it, use a fallback mirror, or self-host.

Everything else in this file is decided.

## 19. Implementation phases

Do not implement everything in one change. Each phase ends with a short report and a review gate. Use branch `feature/06-neighbourhood-insights`.

### Phase 0: reconnaissance (no code changes)
- Read the files in section 2 and verify the table in section 3 against the real working tree (is `apps/api/src/locations/` present? is there a `lib/ttl-cache.ts`? is `createListingsRouter` present?).
- Report differences, the exact files you will touch, and the plan. If the locations module or helpers are missing, state that porting them is step one.
- **Gate:** plan approved.

### Phase 1: backend engine
- Add `apps/api/src/neighbourhood/` with `categories.ts`, `travel.ts` (haversine, walking time), `overpass.ts` (query builder, parser, `OverpassProvider`), `cache` (stale-capable), `service.ts`.
- Unit tests for sections 15.1 to 15.6 and 15.8.
- **Gate:** tests pass; no routes changed yet.

### Phase 2: API routes
- Add `GET /listings/:id/insights` and `GET /neighbourhood/categories`; extend `/map/facilities` (new ids, aliases, `nodes+ways`, span cap, origin params, new fields).
- Route and privacy tests (15.7). Add env placeholders to `.env.example`: `OVERPASS_URL`, `OVERPASS_FALLBACK_URLS`, `OVERPASS_USER_AGENT`, `INSIGHTS_CACHE_TTL_MS`, `MAP_FACILITY_MAX_SPAN_DEG`.
- **Gate:** endpoints verified with the stubbed tests and, optionally, one manual call to the real Overpass; request approval before any production-like load.

### Phase 3: listing page card
- `lib/neighbourhood.ts`, the card components, Suspense, all states, footer copy, "View on map" link.
- **Gate:** manual check of all states.

### Phase 4: map layer
- Controls, `use-facilities`, layer with clustering (dependency approved first), popups, zoom gating, listing circle and origin distances, `?listing=` deep link, listing preview summary, error and stale states, update the old `facilities` client use to the new ids.
- **Gate:** manual check of the map script in section 15.

### Phase 5: polish and handover
- Bangla name rule, accessibility pass, copy review against section 13, remove the alias table if the web is migrated, document the endpoints (HTTP method, auth, params, responses, errors per `api-conventions.md` section 16), update progress tracker with real test results.
- **Gate:** the assigned member confirms; then commit on the feature branch per `ai-workflow-rules.md`. No push or merge without explicit authorisation.

## 20. Ready-to-paste Claude Code prompt

```
You are working in the Rent & Nest monorepo (pnpm + Turborepo, Express API in apps/api, Next.js web in apps/web). Implement the feature specified in docs/feature-spec/06-neighbourhood-insights.md, one phase at a time.

Rules:
- Read first: AGENTS.md, docs/architecture-context.md, docs/api-conventions.md, docs/code-standards.md, docs/ai-workflow-rules.md, docs/ui-context.md, docs/feature-spec/05-interactive-map-web.md, and the full 06 spec. 
- NEVER open, read, print or use any .env file. Use .env.example placeholders only.
- Verify everything against the real repository before editing; do not assume something exists or is missing because the spec says so. The spec's section 3 lists what was inspected.
- Work on branch feature/06-neighbourhood-insights. No database or Prisma schema changes. Use only listing PUBLIC coordinates (publicLatitude/publicLongitude); never read or return private latitude/longitude.
- Follow the existing response envelope { success, data } / { success:false, error:{code,message} }, existing rateLimit and TtlCache helpers, and existing code style. Keep route handlers thin; put logic in apps/api/src/neighbourhood/. No new dependencies without telling me first (the map clustering library needs my approval after you check compatibility with react-leaflet 5 and React 19).
- Do not call the real Overpass API from tests. Stub fetch.
- Do not claim places are open, verified or complete. Show "Based on OpenStreetMap".

Start with Phase 0 only: read, verify section 3 of the spec against the working tree, and report differences, the files you will change and your plan. Make no code changes. Stop and wait for my approval. After each later phase (1 to 5), run typecheck, lint (web) and API tests, report the actual commands and results, list changed files, known limitations and the suggested next step, then wait for my go-ahead. Update my progress tracker at the end of each session. Do not push or merge.
```
