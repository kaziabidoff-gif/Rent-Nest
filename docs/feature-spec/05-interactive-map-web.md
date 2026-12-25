> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# 05 — Interactive Map (Web) Specification

**Project:** Rent & Nest  
**Feature:** Interactive Map and Nearby Facilities  
**Platform:** Web application only  
**Status:** Product decisions confirmed; implementation details use recommended defaults where noted  
**Last updated:** 2026-12-09

---

## 1. Purpose

The Interactive Map is part of Rent & Nest's Discovery and Search module. It allows customers to explore long-term rental properties and short-term venue/stay listings geographically, compare matching listings, and discover nearby facilities.

The map is a discovery interface over the existing Rent & Nest listing data. It is not a separate listing system and must not become a second source of truth.

This specification covers only the web application: Next.js, React, TypeScript and Leaflet/React-Leaflet. Responsive mobile-browser behaviour is included. Expo, React Native and native mobile map implementation are explicitly outside this document.

## 2. Required project context

Before implementation, the agent must read the current versions of:

1. `project-overview.md`
2. `architecture-context.md`
3. `ui-context.md`
4. `code-standards.md`
5. This file: `05-interactive-map-web.md`
6. The actual Prisma schema and migration history
7. Existing listing creation, listing details, listing cards, unified search and API implementation

The project context establishes this baseline:

- Web: Next.js, React and TypeScript.
- Backend: shared Express API using Node.js and TypeScript.
- Database: PostgreSQL on Neon, accessed through Prisma.
- Web map: Leaflet + React-Leaflet.
- Geocoding: Nominatim.
- Nearby facilities: OpenStreetMap / Overpass.
- Authentication: Clerk; Express enforces application authorization.
- Monorepo: pnpm workspaces + Turborepo.

**Repository reality takes precedence over assumptions in this specification.** Inspect actual package versions, paths, schema, migrations, API conventions and UI patterns before changing code. Do not create duplicate models or competing implementations.

## 3. Scope

### 3.1 In scope

- Desktop split-screen listing results and interactive map.
- Responsive web layout, including a Map/List toggle on narrow screens.
- Listing markers for listings matching the active search and filters.
- Marker and listing-card synchronization.
- Visible-map-bounds search initiated by an always-visible “Search this area” control.
- Location search for city, area, neighbourhood, landmark and address.
- Initial map positioning using browser geolocation, subject to permission.
- Approximate public listing coordinates to protect exact property locations.
- Seven nearby-facility categories with independent controls.
- Facility retrieval through Overpass with backend caching.
- Geocoding through Nominatim with backend rate limiting and caching.
- Geographic search using PostGIS, after verifying Neon and installed Prisma support.
- Loading, empty, error, permission-denied and external-service-failure states.
- Accessibility and keyboard-usable listing results.

### 3.2 Out of scope

- Expo or React Native implementation.
- Native mobile map libraries.
- A new database or microservice.
- A separate map-search cache table before performance evidence justifies it.
- Custom map styling for the first release; use a suitable standard OpenStreetMap-compatible map style.
- Directions, routing or navigation.
- Rebuilding the existing listing-management or unified-search modules.

## 4. Confirmed product decisions

The following decisions were selected during product planning.

| Area | Confirmed decision |
|---|---|
| Desktop experience | Split-screen: listing results and map visible together |
| Search results | Map shows only listings matching active search and filters |
| Search area | Search the visible map bounds |
| Search trigger | “Search this area” is always visible; results update when activated |
| Initial map position | Use the user's current location when browser permission is granted |
| Location fallback | If location permission is denied/unavailable, use the manually searched location; if none exists, default to Dhaka |
| Listing markers | Property-type icon plus rental price |
| Marker selection | Show a compact property preview card |
| Listing-card selection | Highlight its marker and move the map to it |
| Marker selection synchronization | Scroll the matching listing into view in the results panel |
| Property-location privacy | Show an approximate neighbourhood location, not the exact property point |
| Location search | City, area, neighbourhood, landmark and address |
| Nearby facilities | Seven independently switchable categories |
| Facility visibility default | All seven categories are enabled by default |
| Narrow web layout | Toggle between Map and List views |
| Base map style | Standard OpenStreetMap-compatible appearance |
| Web map library | Leaflet + React-Leaflet |
| Nearby-facility source | Hybrid: Overpass data retrieved and cached by the backend |
| Geographic search | PostgreSQL/PostGIS |
| Coordinate storage | Separate private/actual and public/approximate coordinates |
| Listing search API | One unified listing-search endpoint supports filters and map bounds |
| External data caching | Cache geocoding and facility results |
| Loading strategy | Load listings first; load facilities after that when the facility layer is requested/active |

Do not silently change these decisions. If repository constraints make a decision impractical, explain the conflict and propose the smallest safe adjustment before proceeding.

## 5. Recommended defaults for unanswered details

These are recommended implementation defaults, not separately confirmed product decisions.

| Topic | Recommended default |
|---|---|
| Owner location input | Support both address search and pin placement on a map |
| Coordinate approximation | Use a server-side, privacy-preserving variable approximation strategy; do not promise a fixed displacement for every property |
| Facility cache TTL | 7 days initially, configurable on the server |
| Geocoding provider | Nominatim through the backend, with caching and rate limiting |
| Listing pagination | Bounded result set with more results loaded as the user scrolls |
| Facility marker click | Show name, category, available address/details and distance when reliably calculable |
| Facility loading | Load after listings; fetch only for the visible map area and enabled categories |
| Facility density | Cluster nearby facilities at lower zoom levels |
| Listing marker density | Cluster at lower zoom levels; show individual icon + price markers when zoomed in |
| Search after map movement | Do not automatically fetch; retain current results until “Search this area” is activated |
| Initial facility categories | All enabled, with independent toggles and a hide-all option |
| Cache storage | Reuse existing cache infrastructure if present; otherwise add a facility cache model only when justified |
| Map-search cache | Do not add initially; measure performance first |

## 6. User experience

### 6.1 Desktop split-screen

The page contains two coordinated regions:

- **Results panel:** listing cards, result count and search/filter controls.
- **Map panel:** interactive map, listing markers, facility markers, map controls and “Search this area”.

Requirements:

- Both panels remain visible on desktop.
- The results panel may scroll independently from the map.
- Scrolling listing results must not unexpectedly move the map.
- Selecting a listing card selects its map marker.
- Selecting a map marker selects and scrolls the matching listing card into view.
- Follow the approved Figma design and existing UI components.
- Do not invent brand colours, typography, spacing, logos or design tokens. If Figma does not define a detail, follow existing components and label new visual decisions as proposed.

### 6.2 Responsive web layout

On narrow screens, do not force the desktop two-column layout into narrow columns.

Provide a clear **Map / List** toggle:

- List mode shows search results.
- Map mode shows the map and map controls.
- Search filters and selected listing state persist when switching views.
- Use touch-friendly controls.
- Do not rely on hover-only interactions.
- Recalculate/invalidate the Leaflet map size when a previously hidden map becomes visible.

### 6.3 “Search this area”

The control is always visible on the map.

1. The user opens the map with the current search results.
2. The user pans or zooms to another area.
3. Existing results remain unchanged.
4. The user clicks **Search this area**.
5. The client sends the current visible bounds and active filters to the unified listing-search API.
6. The backend returns matching listings within those bounds.
7. The map markers and listing panel update from the same result set.
8. Pagination and selected-listing state reset for the new committed search.

Panning or zooming alone must not trigger a new listing search. This avoids surprising changes and unnecessary API traffic.

When a non-geographic filter changes, use the current committed search area and the new filter values. Follow existing search-page apply/debounce behaviour if it already exists.

### 6.4 Initial map position and geolocation

On initial map entry:

1. If browser geolocation is available and the user grants permission, centre the map on the user's current location.
2. If permission is denied, unavailable or times out, use the manually searched location if one exists.
3. If neither is available, centre on Dhaka.
4. Do not repeatedly prompt after denial.
5. Geolocation is a map-centering convenience. Do not expose or persist the user's location to other users.

Geolocation failure must not block map or listing search.

### 6.5 Location search

Support searches for:

- City
- Area
- Neighbourhood
- Landmark
- Address

Recommended interaction:

- Provide an autocomplete input.
- Debounce typing on the client.
- Request suggestions from the backend, not directly from the browser to Nominatim.
- Let the user select a suggestion.
- Centre the map on the selected location and update the search-location state.
- Do not automatically commit a listing search merely because the map was centred; “Search this area” remains the explicit map-bounds search trigger.
- Handle no suggestions, provider timeout, rate limiting and invalid results.

The backend must validate and normalize geocoding results. Treat third-party responses as untrusted input.

## 7. Listing markers and synchronization

### 7.1 Marker content

Each individual listing marker displays:

- A property-type icon.
- Rental price formatted with its currency. The project targets Bangladesh and uses BDT.

Marker content must come from the current API response. Do not hardcode listing prices, names or locations.

At low zoom levels, cluster nearby listing markers. At higher zoom levels, show individual icon + price markers.

### 7.2 Marker selection

When a user selects a listing marker:

- Show a compact preview card.
- Use available listing data such as primary image, title, price/currency, property type and area.
- Highlight the selected marker.
- Select the matching result card and scroll it into view.
- Provide a clear action to open the full listing details page.
- Do not expose the exact/private coordinates or exact property address in the preview.

### 7.3 Listing-card selection

When a user selects a result card:

- Highlight its corresponding marker.
- Pan the map to the listing's public/approximate coordinates.
- Use a sensible zoom level; do not zoom excessively.
- Preserve the current search results.
- If the marker is outside the viewport, move the map to bring it into view.

### 7.4 Listings without coordinates

Listings without usable public coordinates:

- May remain in the results list if they otherwise match the search.
- Must not receive invented map coordinates.
- Must be omitted from the plotted marker collection.
- May be reflected in a count or explanatory hint if useful.
- Must not cause the map to fail when no mappable results exist.

## 8. Search filters

The map and results panel must use the same active filters.

### 8.1 Initial filters

Include these filters in the first release:

1. Property type
2. Minimum rent
3. Maximum rent
4. Bedrooms
5. Furnishing status
6. Availability

Use the existing Prisma enums, model fields and listing-management rules. Do not create duplicate business enums.

### 8.2 Later filters

Keep these out of the initial map-filter scope unless already implemented as shared search capabilities:

- Bathrooms
- Amenities

Do not remove existing unified-search functionality simply to match this initial list.

### 8.3 Filter consistency

- Map markers and list results must represent the same filtered result set.
- A marker must never appear for a listing excluded by active filters.
- Price range boundaries and nullable fields must be handled consistently by the backend.
- Bedroom and furnishing filters apply only to listing types for which the domain model defines those attributes.
- Availability must follow the existing availability business rules; do not infer it from a simplistic status check if a more complete availability model exists.

## 9. Nearby facilities

### 9.1 Categories

All seven categories are enabled by default. Users can independently turn categories off and hide all facility markers.

| Category | Included facility types |
|---|---|
| Healthcare | Hospitals, clinics, pharmacies |
| Education | Schools, colleges, universities |
| Transport | Bus stops, railway stations, metro stations |
| Shopping | Markets, supermarkets, shopping malls |
| Food | Restaurants and cafes |
| Recreation | Parks, playgrounds and gyms |
| Finance | Banks and ATMs |

Keep the mapping from categories to OpenStreetMap tags in one backend-owned configuration. Do not scatter tag strings through frontend components and route handlers.

OpenStreetMap coverage and tagging may be incomplete or inconsistent. Absence of a marker must not be presented as proof that a facility does not exist.

### 9.2 Loading behaviour

- Load listing results first.
- Load nearby facilities after the listing/map experience is usable and facility visibility is enabled.
- Request facilities for a bounded area around the visible map viewport.
- Do not call Overpass for every pan/zoom event.
- Reuse cached results where possible.
- If the cached response contains all categories, filter toggles locally.
- If data is missing or expired, request only the required area/categories.
- When the user commits a new area search, refresh facilities only when needed and subject to cache rules.

### 9.3 Facility markers and details

- Use a distinct, understandable icon for each category.
- Cluster dense facility markers at lower zoom levels.
- On selection, show a compact card with name, category, available address/location description and distance when reliably calculable.
- Identify OpenStreetMap as the source where appropriate.
- Do not claim a facility is open, available, verified or currently operating unless reliable current data supports that claim.

### 9.4 Facility failures

If Overpass is unavailable, rate-limited or returns invalid data:

- Keep listing search and property markers working.
- Show a non-blocking message that nearby facilities could not be loaded.
- Do not clear previously valid cached facility data.
- Allow retry subject to backend rate limits.
- Log operational details server-side without exposing internal errors or credentials.

## 10. Location privacy and coordinates

### 10.1 Required separation

Store two coordinate representations for each mapped listing:

- **Private/actual coordinates:** accurate location supplied or confirmed by the owner; restricted to authorized backend workflows.
- **Public/map coordinates:** approximate location used for public markers and discovery responses.

Actual coordinates must never be included in public listing-search responses, map payloads, public logs, analytics events or client-side serialized data.

### 10.2 Approximation strategy

Use a server-side, privacy-preserving variable approximation strategy rather than promising one fixed displacement for every property.

Requirements:

- Generate public coordinates on the server from the actual coordinates.
- Represent the neighbourhood without providing a reliable way to reverse-engineer the exact property point.
- Avoid predictable offsets that reveal the actual location through repeated observations.
- Do not expose private coordinates in detail, search, error or debug responses.
- Recalculate public coordinates only through an authorized workflow when the actual location changes or privacy policy requires it.
- Never calculate public coordinates in the browser.
- Test that public API responses do not contain private coordinate fields.

The owner location-entry experience should support both address search and pin placement on a map. Store accurate coordinates privately and generate public coordinates on the backend.

### 10.3 Authorization

Only authorized owner/provider workflows and approved administrators may access actual coordinates when required. Public customer map requests receive public coordinates only.

Frontend hiding is not a privacy control. Enforce privacy at the API/data-access boundary.

## 11. Database and Prisma guidance

### 11.1 Preserve the current database

The current Rent & Nest Prisma schema is the source of truth for existing listing fields and relationships. Extend it additively.

The schema supplied during planning includes location information on the existing `Listing` model, including address, city, optional area, and nullable latitude/longitude fields. The agent must inspect the exact current schema and verify field names/types before editing.

Do not:

- Create a second Listing or Property table for the map.
- Duplicate price, property type, listing status, bedroom, furnishing or amenity data.
- Rename existing fields solely to match this document.
- Remove or reinterpret nullable location fields without a migration plan.
- Create a separate PropertyLocation model unless repository inspection establishes a genuine domain need.

### 11.2 Recommended schema changes

Subject to actual schema inspection:

- Preserve existing accurate latitude/longitude fields as private coordinates, or migrate their meaning carefully if current semantics differ.
- Add separate nullable public latitude/longitude fields or an equivalent public spatial representation.
- Consider PostGIS `geography(Point, 4326)` or `geometry(Point, 4326)` and an appropriate GiST index for geographic queries.
- Add a `NearbyFacilityCache` model/table only if no existing cache model or suitable cache infrastructure exists.

A conceptual facility-cache record may need:

- External source/provider identifier.
- Facility name.
- Normalized category and OSM tags.
- Coordinates/spatial point.
- Address or location description when available.
- Source attribution metadata.
- Geographic coverage/query-cell identifier.
- `fetchedAt` and `expiresAt`.
- Created/updated timestamps.

Define uniqueness for source identifiers and indexes for category, location and expiry. Avoid duplicate facilities from overlapping Overpass queries.

### 11.3 Neon and PostGIS verification

Before implementing spatial fields or migrations:

1. Inspect installed Prisma version and current PostgreSQL provider configuration.
2. Verify PostGIS is available on the target Neon project.
3. Verify extension enablement and migration procedure for the target environment.
4. Confirm the supported Prisma approach for spatial fields/queries with the installed version.
5. If Prisma Client cannot express the required spatial query safely, use parameterized raw SQL through Prisma only for that spatial operation.
6. Never concatenate user input into raw SQL.
7. Test migrations against a development database before applying them to shared/production data.

Do not assume PostGIS is enabled merely because the database is PostgreSQL or hosted on Neon.

### 11.4 Migration safety

- Use Prisma migrations and review generated SQL.
- Prefer additive nullable fields initially.
- Backfill public coordinates through a controlled server-side script/job.
- Do not make new public coordinate fields required until existing records are handled.
- Preserve existing listing data.
- Review backup and recovery options before production migration.
- Coordinate shared Listing schema changes with teammates.

## 12. Backend API contracts

The web client must use the shared Express API. Do not access Neon/Prisma directly from browser components.

The routes below are proposed contract names, not claims that routes already exist. Reuse existing API prefixes, validation, response envelopes and error conventions where available.

### 12.1 Unified listing search

**Proposed:** `GET /api/listings`

Support existing search filters and optional geographic bounds.

| Parameter | Meaning |
|---|---|
| `q` | Existing text search, if supported |
| `city` | City filter |
| `area` | Area/neighbourhood filter |
| `propertyType` | Existing property type |
| `minPrice` | Minimum rent |
| `maxPrice` | Maximum rent |
| `bedrooms` | Bedroom filter where applicable |
| `furnished` | Furnishing filter where applicable |
| `availability` | Existing availability filter |
| `north` | North latitude of visible bounds |
| `south` | South latitude of visible bounds |
| `east` | East longitude of visible bounds |
| `west` | West longitude of visible bounds |
| `cursor` or `page` | Follow existing pagination convention |
| `limit` | Bounded page size |

Requirements:

- Bounds are optional so the endpoint can serve ordinary list search.
- Validate coordinate ranges and viewport validity.
- Handle antimeridian-crossing bounds if global search is supported; at minimum reject malformed bounds safely.
- Apply filters and geographic bounds on the backend.
- Use public coordinates for marker inclusion/display; do not return private coordinates.
- Return only listings visible to customers under existing publication, moderation and status rules.
- Return only fields required for cards and markers.
- Use bounded pagination and stable ordering.
- Drive both list and map from the same result set.

Conceptual response; adapt to existing API conventions:

```ts
{
  items: [
    {
      id: string,
      title: string,
      price: number,
      currency: string,
      propertyType: string,
      area: string | null,
      publicLatitude: number,
      publicLongitude: number,
      primaryImage: string | null
    }
  ],
  pagination: {
    nextCursor: string | null,
    hasMore: boolean
  },
  total?: number
}
```

Do not return actual/private latitude or longitude.

### 12.2 Location autocomplete / geocoding

**Proposed:** `GET /api/locations/search?q=...`

- Express calls Nominatim server-side.
- Validate query length and reject blank or abusive input.
- Debounce on the client and apply server-side rate limiting.
- Cache normalized query results.
- Configure a valid identifying application User-Agent/contact as required by current provider policy.
- Return a normalized result: provider ID when available, display label, place type, latitude, longitude and bounding box when available.
- Do not expose provider credentials or raw upstream errors.
- Verify current Nominatim policy and production suitability. Do not treat the public endpoint as unlimited production geocoding.

### 12.3 Nearby facilities

**Proposed:** `GET /api/map/facilities`

Suggested parameters:

- `north`, `south`, `east`, `west`, or a validated centre/radius representation.
- `categories` — selected categories.

Clients must not control cache expiry.

Backend responsibilities:

- Validate and cap geographic extents.
- Translate categories into centrally maintained OSM tag filters.
- Check cache coverage and freshness.
- Query Overpass only for missing/expired coverage.
- Normalize and validate external results.
- Cache results with a default 7-day TTL.
- Return attribution and cache metadata where useful.
- Apply concurrency control, timeouts, limited retries with backoff and rate limits.
- Avoid duplicate concurrent requests for the same area/categories where practical.

Conceptual response; minimize returned tags/details to what the UI needs:

```ts
{
  items: [
    {
      id: string,
      source: "openstreetmap",
      sourceId: string,
      name: string,
      category: string,
      latitude: number,
      longitude: number,
      address: string | null
    }
  ],
  attribution: string,
  cachedAt: string | null
}
```

### 12.4 API security and reliability

- Validate all query parameters at runtime.
- Apply rate limits and maximum bounds/page sizes.
- Treat geocoding and Overpass responses as untrusted input.
- Never leak private coordinates.
- Do not log exact property coordinates in public request logs.
- Use consistent error response shapes.
- Keep upstream calls on the backend.
- Never expose database credentials or privileged service configuration to the browser.

## 13. Frontend component responsibilities

Follow existing repository structure and naming. These are conceptual responsibilities, not mandatory filenames:

- **MapSearchPage / MapSearchLayout:** Coordinates search state, results panel and map panel.
- **ListingResultsPanel:** Renders listing cards, result count and selection state.
- **ListingMap:** Owns the Leaflet map, viewport and layers.
- **ListingMarker:** Renders property icon + price.
- **ListingPreview:** Compact preview for selected marker.
- **FacilityLayer:** Renders facility markers by category.
- **FacilityControls:** Category toggles and hide/show all.
- **MapSearchAreaControl:** Always-visible “Search this area”.
- **LocationSearch:** Autocomplete and selected location.
- **MapListToggle:** Responsive web view switch.

Avoid one giant component. Keep map events, API state and presentation separated. Reuse existing listing cards, filters and UI primitives.

### 13.1 Map state

Maintain explicit state for:

- Current map viewport.
- Last committed search bounds.
- Active search filters.
- Listing result pages and loading state.
- Selected listing ID.
- Selected facility ID.
- Current responsive Map/List view.
- Enabled facility categories.
- Geolocation status.
- Location search query and selected location.
- Facility loading/error state.

Transient map viewport and committed search bounds are different states. Panning must not overwrite committed search bounds until the user activates “Search this area”.

Use the repository's existing server-state/data-fetching solution if present. Avoid duplicate fetch logic and stale-response races. Cancel or ignore outdated requests when a newer search supersedes them.

### 13.2 React-Leaflet and Next.js

- React-Leaflet is browser-dependent; isolate it appropriately so Next.js server rendering does not access browser globals.
- Follow installed Next.js and React-Leaflet versions and existing router conventions.
- Load Leaflet CSS once in the correct application-level location.
- Give the map container a real height; a zero-height parent makes the map appear blank.
- Recalculate/invalidate map size when a hidden responsive Map view becomes visible.
- Clean up event listeners and map instances correctly.
- Provide a non-map listing alternative.
- Verify tile-provider terms, availability, caching restrictions and attribution. Public OSM tile servers are not an unrestricted production tile service.

## 14. External provider policies and attribution

### 14.1 OpenStreetMap tiles and data

- Display required OpenStreetMap attribution visibly on the map.
- Select a tile provider suitable for expected production traffic.
- Do not assume public OSM tile servers provide unlimited or SLA-backed hosting.
- Follow the selected tile provider's usage policy, caching rules and attribution requirements.

### 14.2 Nominatim

- Use Nominatim through Express.
- Cache repeated searches.
- Rate-limit requests and debounce client input.
- Configure an application identifier/contact.
- Verify current usage policy and production suitability.
- If expected usage exceeds public service limits, choose a compliant hosted geocoding provider or self-hosted option. Do not bypass limits.

### 14.3 Overpass

- Use Overpass through Express only.
- Keep queries bounded to a reasonable area and category set.
- Cache results and avoid repeated requests for the same coverage.
- Apply timeouts, limited retries and upstream failure handling.
- Verify current endpoint capacity and acceptable usage before production.
- Keep endpoint configuration centralized and configurable.

## 15. Loading, empty and error states

### Listings

- Initial loading/skeleton.
- Results available.
- No matching listings.
- No mappable listings (list may still contain results).
- Loading next page.
- Search failed with retry action.
- Invalid or unsupported bounds.

### Map

- Map initializing and ready.
- Map tile failure/degraded tile availability.
- Geolocation permission prompt, granted, denied, unavailable and timeout.
- “Search this area” request in progress.
- No results in visible area.

### Facilities

- Not requested yet.
- Loading.
- Available.
- No facilities found for selected area/categories.
- Partial facility data.
- Upstream unavailable/rate-limited.
- Retry available.

Facility errors must never block listing discovery. Preserve valid cached results when refresh fails.

## 16. Performance

- Query listings by geographic bounds in the database; never fetch all listings and filter in the browser.
- Use a spatial index for PostGIS queries.
- Use bounded pagination and stable ordering.
- Return only fields needed for cards and markers.
- Cluster markers at low zoom levels.
- Debounce geocoding autocomplete.
- Do not fetch listing results on every map movement.
- Cache facility/geocoding data in the backend.
- Limit Overpass query size and concurrency.
- Avoid rendering all facilities for a large region; use viewport limits, clustering and sensible caps.
- Measure query plans and response sizes before adding more caching infrastructure.

## 17. Accessibility

- Map controls have accessible names.
- Controls are keyboard operable.
- Provide visible focus states.
- Do not communicate category/selection state by colour alone.
- Ensure adequate contrast and touch targets.
- Listing results remain usable without map interaction.
- Selected-marker information is also available through the listing result/preview.
- Do not trap keyboard focus in map interactions.
- Announce meaningful result-count/search-state changes accessibly where appropriate.

## 18. Testing and acceptance criteria

### Search and results

- [ ] Map displays only listings matching active filters and committed search bounds.
- [ ] Bounds are sent only when “Search this area” is activated.
- [ ] “Search this area” is always visible.
- [ ] Panning/zooming alone does not replace results.
- [ ] Committing a new area updates map and list from the same response.
- [ ] Pagination works without duplicate or missing results.
- [ ] Listings without coordinates remain in list but do not receive fake markers.

### Marker synchronization

- [ ] Listing markers show property-type icon and formatted price.
- [ ] Dense markers cluster at lower zoom levels.
- [ ] Marker selection opens a compact preview.
- [ ] Marker selection highlights and scrolls the matching result card into view.
- [ ] Card selection highlights its marker and moves map to public coordinates.
- [ ] Preview links to full listing details.

### Location and privacy

- [ ] Geolocation uses browser permission and does not repeatedly prompt after denial.
- [ ] Granted geolocation is used for initial map centring.
- [ ] Denied/unavailable geolocation falls back to searched location, then Dhaka.
- [ ] Public map responses contain only approximate/public coordinates.
- [ ] Private coordinates are absent from public list, map, detail, logs and error responses.
- [ ] Owner location entry supports address search and map pin placement, integrated with the existing listing form.

### Nearby facilities

- [ ] All seven categories are enabled by default.
- [ ] Each category can be toggled independently.
- [ ] Users can hide all facility markers.
- [ ] Facilities load after listings and do not block listing discovery.
- [ ] Facility markers cluster at lower zoom levels.
- [ ] Facility selection shows available detail and source context.
- [ ] Cached facility data is reused within its TTL.
- [ ] Overpass failures are non-blocking and do not erase valid cached data.

### Responsive web and accessibility

- [ ] Desktop uses split-screen layout.
- [ ] Narrow web layouts provide a working Map/List toggle.
- [ ] Search/filter/selection state persists across view switching.
- [ ] Map and listing controls are keyboard accessible.
- [ ] Loading, empty, error and permission states are usable.

### Engineering quality

- [ ] No direct database access from browser/client components.
- [ ] No hardcoded listing/facility data as production source of truth.
- [ ] API inputs are runtime validated.
- [ ] External calls are backend-only, rate-limited and cached.
- [ ] Prisma migrations are additive, reviewed and tested.
- [ ] Spatial SQL is parameterized.
- [ ] Relevant unit, integration and UI tests pass.
- [ ] Formatter, linter and TypeScript checks pass for affected packages.
- [ ] Completion report lists changed files, actual checks, limitations and next steps.

## 19. Agentic implementation phases

Do not implement the whole feature in one unreviewed change. Work in small phases with review gates.

### Phase 0 — Repository reconnaissance (no code changes)

- Read all project context documents.
- Inspect monorepo structure and package scripts.
- Inspect current Prisma schema, migrations and database provider.
- Inspect Listing models, listing forms, listing cards, unified search, API routes and validation conventions.
- Identify existing geocoding, map, cache and search utilities.
- Inspect installed versions of Next.js, React, Prisma and map packages.
- Report findings, conflicts, affected packages and proposed file changes.
- Make no code changes.

**Exit gate:** Repository report and implementation plan reviewed and approved.

### Phase 1 — Data and spatial design

- Confirm current Listing location field semantics.
- Verify PostGIS availability on target Neon environment.
- Confirm installed Prisma version's spatial-query approach.
- Design additive private/public coordinate changes.
- Design facility cache and indexes.
- Produce and review migration SQL.
- Test migration and backfill on development database.

**Exit gate:** Schema and migration plan approved; private coordinates remain protected.

### Phase 2 — Backend listing-search contract

- Extend unified listing search with optional map bounds.
- Add runtime validation and stable bounded pagination.
- Use PostGIS spatial filtering and indexes.
- Return public coordinates only.
- Test bounds, filters, pagination and privacy.
- Document API examples.

**Exit gate:** API contract and tests verified independently of the map UI.

### Phase 3 — Geocoding and facility services

- Add backend Nominatim integration with cache and rate limits.
- Add backend Overpass integration and central OSM tag mapping.
- Add facility cache with 7-day default TTL.
- Add bounds validation, timeout and failure handling.
- Test cache hit/miss/expiry, duplicate requests and upstream errors.

**Exit gate:** External services are backend-only and failures do not affect listing search.

### Phase 4 — Web map foundation

- Add Leaflet + React-Leaflet following installed versions.
- Implement client-only map loading and tile attribution.
- Implement desktop split-screen and responsive Map/List toggle.
- Implement initial centring and geolocation fallback.
- Implement always-visible “Search this area” and committed-bounds behaviour.

**Exit gate:** Map renders responsively and does not search on every pan/zoom.

### Phase 5 — Listing markers and synchronization

- Add property-type + price markers.
- Add marker clustering.
- Add compact preview cards.
- Synchronize marker and listing selection.
- Scroll selected listing into view.
- Add pagination and empty states.

**Exit gate:** List and map stay consistent through selection, filters and area searches.

### Phase 6 — Nearby facility layer

- Add seven category controls, all enabled initially.
- Load facilities after listings.
- Render category markers and clustering.
- Add facility detail card.
- Add loading, empty, cache and error states.

**Exit gate:** Facility layer works independently and cannot block property discovery.

### Phase 7 — Hardening and release readiness

- Test privacy and authorization.
- Test performance with realistic data volumes.
- Test desktop and narrow web breakpoints.
- Test keyboard navigation and accessibility.
- Verify OSM/Nominatim/Overpass/tile-provider policies and attribution.
- Run formatter, lint, typecheck and tests.
- Document environment variables and operational limits.
- Produce completion report.

**Exit gate:** Acceptance checklist is complete or remaining limitations are documented.

## 20. Instructions for the coding agent

1. Treat this file and shared context files as requirements, but inspect the repository before making assumptions.
2. Start with Phase 0 and make no code changes until the reconnaissance report is reviewed.
3. Use the existing Listing model and database; do not duplicate listing data.
4. Keep PostgreSQL as the source of truth.
5. Keep business logic, authorization, geocoding and Overpass access in Express.
6. Keep private coordinates server-side; public discovery receives public coordinates only.
7. Follow existing code structure; do not reformat unrelated files.
8. Use TypeScript and runtime validation; avoid `any`.
9. Use migrations for schema changes and review destructive operations.
10. Verify installed library versions and current provider policies rather than guessing APIs.
11. Never claim a test passed unless it was run.
12. Keep changes small, explainable and understandable by the assigned student.
13. After each phase, report changed files, decisions, commands/checks run, results, open issues and the next proposed phase.
14. Do not introduce a new service/database or silently expand scope.
15. If a requirement conflicts with repository reality or an existing shared feature, stop and report the conflict instead of building a competing solution.

## 21. Items to verify during implementation

These must be resolved before the affected code ships:

- Exact repository paths and existing search/API contracts.
- Exact current Prisma model and field names/types.
- Installed Prisma version and spatial-query support.
- PostGIS availability and migration procedure on the target Neon project.
- Production-suitable OSM tile provider.
- Current Nominatim and Overpass policies and endpoint capacity.
- Exact Figma screen/frame and approved design tokens.
- Public-coordinate approximation algorithm and privacy parameters.
- Whether existing cache infrastructure can be reused.

## 22. Definition of done

The web Interactive Map is ready when:

- Desktop split-screen and narrow-screen Map/List toggle work.
- Search results and map markers represent the same active filters and committed bounds.
- “Search this area” controls geographic result refresh.
- Listing markers, preview cards and result cards stay synchronized.
- Nearby facilities work across all seven categories, are cached and fail independently of listing search.
- Public map responses never expose exact property coordinates.
- Implementation follows Rent & Nest architecture, Prisma schema and code standards.
- Required tests and quality checks have actually run and been reported.
- The assigned student can explain the data flow, external integrations, privacy model and implementation decisions.

**This document is a feature specification, not evidence that the feature has been implemented.**
