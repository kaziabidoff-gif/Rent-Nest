# Feature 16 — AI Rent Price Coach

**Status:** Implemented on 2026-12-20
**Scope:** Verified hosts, long-term rentals and short-term venues/stays
**Currency:** BDT

## Goal

Give hosts a transparent, optional price reference while creating or editing a listing. The coach compares the listing with public, published marketplace asking prices. It never saves or changes a listing price unless the host explicitly chooses **Use typical price**.

## Host experience

- The coach appears below the price field in both long-term and short-term host forms.
- Hosts request guidance using their current city, optional area, listing type and relevant form details.
- Results show lower typical (25th percentile), typical (median) and upper typical (75th percentile) prices, the number and scope of comparisons, and the current price's distance from the median when one is entered.
- Anthropic Claude provides a short explanation of the database-derived statistics. Hosts can explicitly copy the median into the price field, review it, and still choose whether to save.
- If fewer than three suitable listings are available, the coach shows the sample count without inventing a range or calling Claude.
- Results are advisory, are not a formal valuation, and use asking prices—not completed rental or booking transactions. Extra charges are excluded.

## Comparison rules

- Only active `PUBLISHED` listings in BDT are considered. The requesting host's own listings are excluded.
- Long-term comparisons use the same city and property type. If at least three matching listings exist in the exact area, the area is used; otherwise the coach falls back to the city. Bedroom count and floor area within ±25% are additional filters only when at least three matches remain.
- Short-term comparisons use the same city, category, pricing unit and booking duration unit. Per-session listings must also match session length. If at least three matches remain, capacity within 50–150% of the draft capacity is used as an additional filter.
- At least three comparisons are required. Quartiles are computed by the API from listing prices; Claude only explains the calculated results and is not allowed to supply or calculate prices.
- Comparison inputs are validated server-side; only aggregate statistics and minimal listing context are sent to Anthropic. Listing IDs, titles, addresses and owner details are not sent.

## API

`POST /api/v1/listings/price-coach` requires an authenticated, active, verified provider and shares the existing 10-requests-per-minute AI generation limiter.

The explanation uses Anthropic's Messages API with `ANTHROPIC_API_KEY` configured privately on the API server. `ANTHROPIC_MODEL` is optional and defaults to `claude-haiku-5-5`. Other Gemini-powered features are unchanged.

The request is discriminated by `listingType`:

- `LONG_TERM`: `propertyType`, `city`, optional `area`, `currentPrice`, `bedrooms`, `floorAreaSqft`.
- `SHORT_TERM`: `category`, `pricingUnit`, `durationUnit`, `city`, optional `area`, `currentPrice`, `capacity`, and `sessionDurationMinutes` for per-session pricing.

The response contains the sample count, area/city scope, comparison basis, quartile prices or explicit `null` values when data is insufficient, current-price delta, unit, and optional AI explanation.

## Acceptance checks

- Only verified providers can request guidance; invalid input is rejected before database/model calls.
- Comparisons exclude unpublished, archived, non-BDT and caller-owned listings, and match the correct listing type and pricing unit.
- Area fallback, optional feature matching, quartile calculation and insufficient-data behavior are covered by API tests.
- Missing Anthropic configuration and upstream failures are returned as errors; the UI preserves the host's control of the final price.
