# Rent & Nest — Issue & Solution Log

> Updated whenever a meaningful issue, bug or technical problem is encountered or resolved. Record actual observations and verified solutions.

## Current Issues
- Public coordinates are nullable and have no backfill workflow yet; published records without them intentionally remain in list results without invented markers.
- Overpass/Nominatim are configured as public upstream defaults and need production policy/rate-limit review before deployment.

## Resolved Issues
- Leaflet caused Next.js prerender failure because it accessed `window`; the map is now loaded through a client-only dynamic import. Verified by successful web production build.
- Existing listing serialization exposed private coordinate fields; the API now strips actual coordinates and returns only separate public coordinate fields.
- Map movement no longer triggers listing searches automatically; the visible bounds are committed only by the “Search this area” action.

## Known Limitations
<!-- Known problems or limitations that remain -->

## Session Notes
- 2026-12-09: Leaflet packages were installed with network approval. Prisma generation initially hit a local cache permission error and succeeded on the elevated retry. API/web typechecks passed; the first web build exposed the `window` boundary and the follow-up build passed.
