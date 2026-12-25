> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Rent & Nest — Issue & Solution Log

> Updated whenever a meaningful issue, bug or technical problem is encountered or resolved. Record actual observations and verified solutions.

## Current Issues
- Public coordinates are nullable and have no backfill workflow yet. Published records without them intentionally remain in list results without invented markers.
- Rate limits and caches for Nominatim/Overpass are in-process. A multi-instance deployment needs a shared store. Set a real contact in `GEOCODING_USER_AGENT` before production (required by the Nominatim usage policy).

## Resolved Issues
- **2026-12-10 — Mobile listing images never rendered.** The mobile app read `media[].url`, but the API returns `media[].fileUrl`. Fixed the type and the card.
- **2026-12-10 — Mobile category taps returned no results.** The listing type was sent as free-text `q`. Categories now send `type`/`propertyType` filters.
- **2026-12-10 — Mobile auth errors crashed the handler.** `result.error.errors[0]` does not exist on Clerk's `ClerkError`. Now uses `longMessage ?? message`.
- **2026-12-10 — Bootstrap accepted an unverified primary email.** Removed the fallback; only verified addresses are accepted.
- **2026-12-10 — `GET /listings/:id` returned 500 for non-UUID IDs.** IDs are validated first and return 404.
- **2026-12-10 — Location search called Nominatim on every keystroke and the cache had no size limit.** Added web debounce/abort, API per-IP rate limits, size-capped TTL caches and ≤1 request/s outbound spacing.
- **2026-12-10 — Map location results and geolocation did not move the map.** Both now fly to the place and search that area.
- **2026-12-10 — All prices showed "/ month".** Short-term prices now use the listing's duration unit.
- **2026-12-10 — Web lint was broken.** Next 16 removed `next lint`. Added an ESLint 9 flat config and fixed the 4 `set-state-in-effect` errors it reported.
- **2026-12-10 — `pnpm typecheck` skipped mobile**, which had 8 type errors. Added the script, fixed the errors and removed the Expo starter files.
- Leaflet caused a Next.js prerender failure because it accessed `window`. The map is now loaded through a client-only dynamic import. Verified by a successful web production build.
- Listing serialization exposed private coordinate fields. The API now strips actual coordinates and returns only the separate public coordinate fields.
- Panning the map does not trigger listing searches automatically. Searches run on "Search this area", or after the user picks a location or grants geolocation.

## Known Limitations
- ESLint must stay on v9 until `eslint-plugin-react`, `jsx-a11y` and `import` support v10.
- `eslint@9` is reported as deprecated by pnpm, and there is an unrelated unmet `expo` peer warning.

## Session Notes
- 2026-12-10: Bug-fix pass. See the progress tracker for the checks that were run.
- 2026-12-09: Leaflet packages were installed with network approval. Prisma generation initially hit a local cache permission error and succeeded on the elevated retry. API/web typechecks passed; the first web build exposed the `window` boundary and the follow-up build passed.
