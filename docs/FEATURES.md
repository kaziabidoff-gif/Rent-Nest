# Feature guide

Find your feature, read its files in order, and change it live.

## How to read this

Paths are shortened:

| Short form | Means |
|---|---|
| `api/` | `apps/api/src/modules/` |
| `web/` | `apps/web/features/` |
| `app/` | `apps/web/app/` (one folder per page address) |
| `schema/` | `apps/api/prisma/schema/` |

A request travels: page → component → `*.api.ts` → `*.routes.ts` → `*.service.ts` → database table. Every API address is mounted in `api/index.ts`.

Run all tests with `pnpm --filter @rent-nest/api test` and `pnpm --filter @rent-nest/web test`. Each feature below also has the command for its own test, run from the repository root.

**Before the demo, know these:**
- Some limits are written twice, once in the web app and once in the API. Change both, or the screen and the server disagree. The tables below say where.
- A new status, or a new field that is stored, needs a database migration. Try it on a local Postgres first and never edit an old migration.
- Visible text is mostly in `apps/web/shared/i18n/en.ts` and `apps/web/shared/i18n/bn.ts`. Add to both.

| Member | Features |
|---|---|
| Labiba | [Long-term listings](#long-term-rental-listings), [Photo and video upload](#photo-and-video-upload), [Provider analytics](#provider-analytics-reports), [AI description](#ai-property-description) |
| Kazi | [Map](#interactive-map-and-coordinates), [Neighbourhood](#neighbourhood-insights), [Availability](#dates-time-slots-and-availability), [Agreement analyzer](#ai-rental-agreement-analyzer) |
| Abdullah | [Bookings](#short-term-booking-and-cancellation), [Inquiries and visits](#long-term-inquiries-and-visits), [Reviews](#reviews-and-ratings), [Moderation](#ai-content-audit-and-admin-moderation) |
| Maisha | [Venues and stays](#short-term-venues-and-stays), [Search and favourites](#search-filters-and-favourites), [Notifications](#notifications-and-email-reminders), [Chatbot](#ai-chatbot) |

[Extras and shared parts](#extras-outside-the-16-features) are at the end.

---

# Labiba

## Long-term rental listings

A verified host creates a monthly rental, saves it as a draft and submits it for admin review.

Once approved, the owner can edit it, mark it as rented or take it down (`api/long-term/long-term.service.ts`, `setHomeStatus`). A new price, address or photo waits for an admin (`api/listings/listings.changes.ts`). Every 30 days the owner is asked whether it is still available, and it is hidden after 7 days without an answer (`api/long-term/long-term.upkeep.ts`). The public sees only the area; the street address comes from `api/listings/listings.address.ts`.

**Open:** `/host/listings` and `/host/listings/new`

**Read in order**
1. `app/host/listings/new/page.tsx`
2. `web/long-term/components/long-term-form.tsx`, then `web/long-term/components/long-term-list.tsx`
3. `web/long-term/long-term.api.ts`
4. `api/long-term/long-term.routes.ts`
5. `api/long-term/long-term.validation.ts`, then `api/long-term/long-term.service.ts`
6. `schema/listings.prisma`: `Listing`, `LongTermDetails`

**Touches:** photos (`MediaManager` in the form), AI description (`AiDescriptionAssistant`), price coach (`AiPriceCoach`), map (`LocationPicker`), inquiries and visits (`web/long-term/components/long-term-actions.tsx`), sign-in and host check (`api/listings/listings.provider.ts`).

**Test:** `cd apps/api && node --import tsx --test src/modules/long-term/long-term.validation.test.ts src/modules/long-term/long-term.routes.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Title or description length limit | `api/long-term/long-term.validation.ts` | `validateLongTermListingInput`, `text` |
| Make an optional field required (floor number, deposit) | `api/long-term/long-term.validation.ts` | `floorNumber`, `securityDeposit` |
| The same field on the form | `web/long-term/components/long-term-form.tsx` | `emptyForm`, `fields`, `toForm` |
| The order of the host's own listings | `api/long-term/long-term.service.ts` | `getMyListings`, `orderBy` |
| What happens on "submit for review" | `api/long-term/long-term.service.ts` | `submitLongTermListing` |
| An error message for a bad number | `api/long-term/long-term.validation.ts` | `numeric`, `integer` |

## Photo and video upload

Hosts upload photos and videos straight to Cloudflare R2, order them and pick the cover.

**Open:** the edit screen of any listing, `/host/listings/[id]/edit`

**Read in order**
1. `web/media/components/media-manager.tsx`, then `web/media/components/media-rules.ts`
2. `web/media/media.api.ts`
3. `api/media/media.routes.ts`
4. `api/media/media.service.ts`, then `api/media/media.storage.ts`
5. `schema/listings.prisma`: `ListingMedia`

The browser asks the API for a signed address (`presignListingMedia`), uploads the file there (`uploadFileToStorage`), then confirms it (`confirmListingMedia`).

**Touches:** every listing screen shows pictures through `web/media/components/listing-gallery.tsx`; the API turns stored files into links in `api/media/media.presenter.ts`; a pasted cover link is handled by `api/media/media.cover-photo.ts`.

**Test:** `cd apps/api && node --import tsx --test src/modules/media/media.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Largest photo or video size (both) | `api/media/media.storage.ts` | `MAX_IMAGE_BYTES`, `MAX_VIDEO_BYTES` |
| The same in the browser | `web/media/components/media-rules.ts` | `RULES` |
| How many files or videos per listing (both) | `api/media/media.storage.ts` | `MAX_MEDIA_PER_LISTING`, `MAX_VIDEOS_PER_LISTING` |
| The same in the browser | `web/media/components/media-rules.ts` | `MAX_ITEMS`, `MAX_VIDEOS` |
| The "too many files" message | `api/media/media.service.ts` | `assertMediaQuota` |
| Which photo becomes the cover | `api/media/media.service.ts` | `normalizeMedia` |
| How long an upload link works | `api/media/media.storage.ts` | `PRESIGNED_UPLOAD_TTL_SECONDS` |

## Provider analytics reports

Admins see totals, trends and a table of hosts for a chosen period, and can download it as CSV.

**Open:** `/admin/reports` (admin account)

**Read in order**
1. `app/admin/reports/page.tsx`
2. `web/analytics/components/analytics-report.tsx`, then `web/analytics/components/trend-chart.tsx`
3. `web/analytics/analytics.api.ts`, `web/analytics/format.ts`
4. `api/analytics/analytics.routes.ts`
5. `api/analytics/analytics.validation.ts`, then `api/analytics/analytics.service.ts`
6. Reads `schema/listings.prisma`, `schema/bookings.prisma`, `schema/inquiries-visits.prisma`, `schema/reviews.prisma`; stores nothing.

**Touches:** admin sign-in (`api/admin/admin.middleware.ts`), and the data of bookings, inquiries, visits, reviews and favourites.

**Test:** `cd apps/api && node --import tsx --test src/modules/analytics/analytics.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Add a period such as "last 14 days" (API) | `api/analytics/analytics.validation.ts` | `ANALYTICS_PERIODS`, `presetRange` |
| The same in the dropdown | `web/analytics/format.ts` | `PERIOD_OPTIONS`, `AnalyticsPeriod` |
| Longest custom range (both) | `api/analytics/analytics.validation.ts` | `MAX_RANGE_DAYS` |
| Which bookings count as money earned | `api/analytics/analytics.service.ts` | `GROSS_VALUE_STATUSES` |
| A column in the CSV download | `api/analytics/analytics.service.ts` | `PROVIDER_CSV_HEADERS`, `providerRowsToCsv` |
| Hosts per page | `web/analytics/components/analytics-report.tsx` | `PAGE_SIZE` |

## AI property description

While creating a long-term listing, the host gets a description written by Gemini, in English or Bangla, and can speak the highlights.

**Open:** `/host/listings/new`, the assistant under the description box

**Read in order**
1. `web/ai-description/ai-description-assistant.tsx`, then `web/ai-description/ai-assistant-support.ts`
2. `web/ai-description/ai-description.api.ts`
3. `api/ai-description/ai-description.routes.ts`
4. `api/ai-description/ai-description.service.ts`, then `api/ai-description/ai-description.generator.ts`

Nothing is saved until the host saves the listing.

**Touches:** shared Gemini helpers (`apps/api/src/core/gemini.ts`), and one rate limiter shared with the price coach (`api/listings/listings.generation-limit.ts`).

**Test:** `cd apps/api && node --import tsx --test src/modules/ai-description/ai-description.generator.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Add a writing tone (API) | `api/ai-description/ai-description.generator.ts` | `DESCRIPTION_TONES`, `toneGuidance` |
| The same in the dropdown | `web/ai-description/ai-assistant-support.ts` | `tones` |
| What the AI is told to do | `api/ai-description/ai-description.generator.ts` | `buildSystemInstruction`, `buildUserPrompt` |
| Which listing details it receives | `api/ai-description/ai-description.generator.ts` | `listingFacts` |
| Requests allowed per minute (also affects price coach) | `api/listings/listings.generation-limit.ts` | `createGenerationLimit` |
| How long to wait for Gemini | `api/ai-description/ai-description.generator.ts` | `GEMINI_TIMEOUT_MS` |

---

# Kazi

## Interactive map and coordinates

Listings appear as price pins on a map with a place search; hosts pick a location, and the public only sees an approximate one.

**Open:** `/listings?view=map`, the Map view of search (`/map` redirects there)

**Read in order**
1. `app/listings/page.tsx`
2. `web/map/explore/map-client.tsx`, then `web/map/explore/map-search.tsx`
3. Its hooks: `web/map/explore/use-map-start.ts`, `web/map/explore/use-map-listings.ts`, `web/map/explore/use-location-search.ts`
4. `web/map/map.api.ts`
5. `api/locations/locations.routes.ts`, then `api/locations/locations.service.ts` (place names from Nominatim)
6. `api/listings/listings.coordinates.ts` (the approximate pin); columns in `schema/listings.prisma`: `Listing`

The pins themselves come from the search feature (`getMapListings` calls the listings address).

**Touches:** search (`api/search/search.service.ts`), neighbourhood layers (`web/map/explore/facilities/use-facilities.ts`), listing forms (`web/map/components/location-picker.tsx`), dashboards (`web/map/components/nearby-panel.tsx`).

**Test:** `cd apps/web && node --import ../api/node_modules/tsx/dist/loader.mjs --test features/map/components/geo.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| How far the approximate pin is moved | `api/listings/listings.coordinates.ts` | `approximateCoordinates` |
| How soon the place search runs, or its shortest word | `web/map/explore/map-search-parts.tsx` | `LOCATION_SEARCH_DEBOUNCE_MS`, `LOCATION_SEARCH_MIN_LENGTH` |
| What a price pin says | `web/map/components/price-pin.ts` | `pricePinIcon`, `pinLabel` |
| The default centre of the map | `web/map/components/geo.ts` | `DHAKA` |
| The "near you" distance | `web/map/components/geo.ts` | `NEARBY_RADIUS_M` |
| The card shown for a result | `web/map/explore/map-result-card.tsx` | `MapResultCard` |

## Neighbourhood insights

Shows food, shops, hospitals, schools and more near a listing, using OpenStreetMap.

**Open:** any listing page, the "Neighbourhood" box; or the category buttons on the map view of `/listings`

**Read in order**
1. `app/listings/[id]/page.tsx`
2. `web/neighbourhood/components/neighbourhood-card.tsx`, then `web/neighbourhood/components/neighbourhood-categories.tsx`
3. `web/neighbourhood/neighbourhood.api.ts`
4. `api/neighbourhood/neighbourhood.routes.ts`, then `api/neighbourhood/neighbourhood.validation.ts`
5. `api/neighbourhood/neighbourhood.service.ts`, `api/neighbourhood/neighbourhood.overpass.ts`
6. `api/neighbourhood/neighbourhood.categories.ts`, `api/neighbourhood/neighbourhood.config.ts`

No table of its own: it reads the listing's coordinates and caches the answers in memory.

**Touches:** the map (`web/map/explore/facilities/facility-layer.tsx`).

**Test:** `cd apps/api && node --import tsx --test src/modules/neighbourhood/neighbourhood.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Add or hide a category | `api/neighbourhood/neighbourhood.categories.ts` | `CATEGORIES`, `def` |
| Its icon on the map | `web/map/explore/facilities/category-icons.ts` | `CATEGORY_GLYPHS`, `FALLBACK_CATEGORIES` |
| The search radius | `api/neighbourhood/neighbourhood.config.ts` | `DEFAULT_RADIUS_M`, `INSIGHT_RADII` |
| Places shown before "show more" | `web/neighbourhood/components/neighbourhood-categories.tsx` | `INITIAL_ROWS` |
| Walking time estimate | `api/neighbourhood/neighbourhood.travel.ts` | `walkingMinutes`, `travelConfig` |
| Requests allowed per minute | `api/neighbourhood/neighbourhood.config.ts` | `rateLimits` |
| How far you must zoom before places load | `web/map/explore/facilities/use-facilities.ts` | `FACILITY_MIN_ZOOM` |

## Dates, time slots and availability

Hosts set weekly hours and block time; guests see which days and slots are free.

**Open:** `/host/calendar`, and the booking box on a short-term listing

**Read in order (guest)**
1. `web/availability/components/booking-panel.tsx`
2. `web/availability/use-booking-selection.ts`, `web/availability/use-listing-calendar.ts`, `web/availability/use-day-slots.ts`
3. `web/availability/availability.api.ts`
4. `api/availability/availability.routes.ts`
5. `api/availability/availability.service.ts`, then `api/availability/availability.calendar.ts`, `api/availability/availability.slots.ts`, `api/availability/availability.rules.ts`

**Read in order (host)**
1. `web/availability/components/host-calendar.tsx`, `web/availability/components/weekly-hours-editor.tsx`
2. `api/availability/availability.host-service.ts`, `api/availability/availability.agenda-service.ts`
3. `schema/bookings.prisma`: `AvailabilityRule`, `BlockedPeriod`

All times are Bangladesh time: `api/availability/availability.dhaka-time.ts`.

**Touches:** bookings import its rules (`api/bookings/bookings.service.ts`), visits too (`api/visits/visits.service.ts`), and experience seats close times (`api/availability/availability.busy-times.ts`).

**Test:** `cd apps/api && node --import tsx --test src/modules/availability/availability.engine.test.ts src/modules/availability/availability.service.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| How far ahead people can book | `api/availability/availability.engine-config.ts` | `MAX_ADVANCE_DAYS` |
| Time windows per day (both) | `api/availability/availability.engine-config.ts` | `MAX_WINDOWS_PER_DAY` |
| The same in the hours editor | `web/availability/hours-model.ts` | `MAX_WINDOWS`, `DEFAULT_WINDOW` |
| Default check-in and check-out time | `api/availability/availability.engine-config.ts` | `DEFAULT_NIGHT_CHECK_IN`, `DEFAULT_NIGHT_CHECK_OUT` |
| Longest period a host can block | `api/availability/availability.engine-config.ts` | `MAX_BLOCK_DAYS` |
| When a day counts as "few times left" | `api/availability/availability.calendar.ts` | `buildSlotMonth` |
| A check on weekly hours input | `api/availability/availability.validation.ts` | `parseWeeklyHours`, `parseDay` |

## AI rental agreement analyzer

A tenant or landlord pastes or uploads an agreement and gets its terms, risks, missing clauses and questions to ask.

**Open:** `/dashboard/agreements`, or the link on a long-term listing

**Read in order**
1. `app/dashboard/agreements/page.tsx`
2. `web/agreements/agreement-analyzer.tsx`, `web/agreements/use-agreement-analysis.ts`, `web/agreements/result-view.tsx`
3. `web/agreements/agreements.api.ts`
4. `api/agreements/agreements.routes.ts`, then `api/agreements/agreements.validation.ts`
5. `api/agreements/agreements.service.ts`, then `api/agreements/agreements.prompt.ts`, `api/agreements/agreements.gemini.ts`, `api/agreements/agreements.result.ts`
6. `api/agreements/agreements.checks.ts`, `api/agreements/agreements.compare.ts`, `api/agreements/agreements.thresholds.ts`
7. `schema/ai.prisma`: `AiActivityLog` (that a check happened, never the agreement text)

**Touches:** long-term listings, for the comparison and the link (`web/agreements/agreement-link.tsx`).

**Test:** `cd apps/api && node --import tsx --test src/modules/agreements/agreements.test.ts src/modules/agreements/agreements.routes.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Analyses allowed per day | `api/agreements/agreements.service.ts` | `DAILY_LIMIT`, `checkDailyLimit` |
| When a deposit or notice period is flagged | `api/agreements/agreements.thresholds.ts` | `THRESHOLDS` |
| Add a rule of our own | `api/agreements/agreements.checks.ts` | `runChecks` |
| Text length or file limits (both) | `api/agreements/agreements.validation.ts` | `MIN_TEXT_CHARS`, `MAX_TEXT_CHARS`, `MAX_FILES` |
| The same in the browser | `web/agreements/file-rules.ts` | `MIN_TEXT_CHARS`, `MAX_TEXT_CHARS`, `MAX_FILES` |
| What the AI is told to do | `api/agreements/agreements.prompt.ts` | `buildSystemInstruction` |
| How many risks or questions are kept | `api/agreements/agreements.result.ts` | `LIMITS` |

---

# Abdullah

## Short-term booking and cancellation

A customer requests a stay or slot, the host approves it, and either side can cancel by the rules.

**Open:** the booking box on a short-term listing, `/dashboard/bookings`, `/host/bookings`

**Read in order**
1. `web/availability/use-booking-request.ts` (sends the request)
2. `web/bookings/components/bookings-list.tsx`, then `web/bookings/components/booking-detail.tsx`
3. `api/bookings/bookings.routes.ts`
4. `api/bookings/bookings.service.ts`: `getAvailability`, `createBooking`, `decideBooking`, `cancelBooking`
5. `api/bookings/bookings.rules.ts`, `api/bookings/bookings.email.ts`, `api/pricing/pricing.quote.ts`
6. `schema/bookings.prisma`: `Booking`, `BookingLine`, `BookingCancellation`

**Touches:** availability (date checks), payments (`api/payments/payments.refunds.ts`, `api/bookings/bookings.payment.ts`, `api/bookings/bookings.holds.ts`), notifications (inside the same transaction), experience seats.

**Test:** `cd apps/api && node --import tsx --test src/modules/bookings/bookings.rules.test.ts`. With a local Postgres, `apps/api/scripts/verify-bookings.mts` checks the real flow.

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Refund rule when someone cancels | `api/payments/payments.cancellation-rule.ts` | `guestRefundShare` |
| How long an unpaid booking is held | `api/payments/payments.holds.ts` | `ACCEPTED_HOLD_MINUTES`, `INSTANT_HOLD_MINUTES` |
| Which status may follow which | `api/bookings/bookings.rules.ts` | `canTransitionBooking` |
| When a customer may no longer cancel | `api/bookings/bookings.service.ts` | `cancelBooking`, `cancellableStatuses` |
| Hours before a stay is marked completed | `api/bookings/bookings.service.ts` | `AUTO_COMPLETE_HOURS`, `expireAndCompleteBookings` |
| A check on the request (guest count) | `api/bookings/bookings.routes.ts` | `guestCount` |
| Email wording | `api/bookings/bookings.email.ts` | `CUSTOMER_COPY`, `HOST_COPY` |
| Order of the booking list | `api/bookings/bookings.service.ts` | `listBookings`, `orderBy` |
| How a price is worked out | `api/pricing/pricing.quote.ts` | `quote`, `baseQuantity` |

## Long-term inquiries and visits

A customer messages a host about a rental and asks to visit; the host replies, approves or proposes another time.

**Open:** the right side of a long-term listing, `/dashboard/inquiries`, `/dashboard/visits`, `/host/inquiries`, `/host/visits`

**Read in order (inquiries)**
1. `web/inquiries/components/inquiry-actions.tsx`, `web/inquiries/components/inquiries-list.tsx`, `web/inquiries/components/inquiry-detail.tsx`
2. `api/inquiries/inquiries.routes.ts`, then `api/inquiries/inquiries.service.ts`

**Read in order (visits)**
1. `web/visits/components/visit-request.tsx`, `web/visits/components/visits-list.tsx`
2. `api/visits/visits.routes.ts`, then `api/visits/visits.service.ts`
3. `schema/inquiries-visits.prisma`: `RentalInquiry`, `PropertyVisit`, `PropertyVisitEvent`

**Touches:** availability (opening hours and the date picker `web/availability/components/visit-slot-field.tsx`), notifications, long-term listings.

**Test:** these two have no test file yet. Run `pnpm --filter @rent-nest/api typecheck` and try the screens.

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Longest message (both) | `api/inquiries/inquiries.routes.ts` | `validMessage` |
| The same on the form | `web/inquiries/components/inquiry-actions.tsx` | `maxLength` |
| What a closed inquiry refuses | `api/inquiries/inquiries.service.ts` | `sendInquiryMessage`, `updateInquiryStatus` |
| Visit length | `api/visits/visits.service.ts` | `VISIT_DURATION_MS`, plus `VISIT_SLOT_MINUTES` in availability |
| Which visit states block a time | `api/visits/visits.service.ts` | `reservingStatuses` |
| What a host can do to a visit | `api/visits/visits.service.ts` | `providerVisitAction` |

## Reviews and ratings

After a completed stay or experience, or a completed visit to a home, a customer rates it and writes a review.

**Open:** the bottom of a listing page, and `/dashboard/reviews`

**Read in order**
1. `web/reviews/components/reviews-section.tsx`, `web/reviews/components/my-reviews.tsx`
2. `api/reviews/reviews.routes.ts`
3. `api/reviews/reviews.rules.ts`, then `api/reviews/reviews.service.ts`
4. `schema/reviews.prisma`: `Review`, `ReviewReport`

**Touches:** bookings and property visits (only a completed one can be reviewed), AI audit (`api/reviews/reviews.content-audit.ts`), admin audit log (`api/admin/admin.audit.ts`).

**Test:** `cd apps/api && node --import tsx --test src/modules/reviews/reviews.rules.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Shortest or longest review (both) | `api/reviews/reviews.rules.ts` | `MIN_REVIEW_LENGTH`, `MAX_REVIEW_LENGTH` |
| The same on the form and its text | `web/reviews/components/reviews-section.tsx` | `minLength`, `maxLength` |
| The star range | `api/reviews/reviews.rules.ts` | `validateReviewInput` |
| Add a sort order | `api/reviews/reviews.rules.ts` | `ReviewSort`, `parseReviewSort` |
| What that sort does | `api/reviews/reviews.service.ts` | `orderByBySort` |
| Which listing types can be reviewed | `api/reviews/reviews.service.ts` | `REVIEWABLE_TYPES` |

## AI content audit and admin moderation

Gemini flags doubtful reviews; admins approve hosts and listings, handle reports and see an audit log.

Anyone signed in can report a listing (`api/listing-reports/`), and an admin can hide it. Admins also approve changes to live homes and tick "ID checked" on a host, which is what shows the "Verified host" badge.

**Open:** `/admin`, `/admin/reviews`, `/admin/hosts`, `/admin/listings`, `/admin/content`, `/admin/disputes`

**Read in order**
1. `app/admin/layout.tsx`, `web/admin/components/admin-shell.tsx`
2. `web/reviews/components/review-moderation-queue.tsx`, `web/admin/admin.api.ts`
3. `api/admin/admin.routes.ts`, then `api/admin/admin.validation.ts`, `api/admin/admin.service.ts`
4. `api/admin/operations/admin-operations.routes.ts`, then `api/admin/operations/admin-operations.service.ts`
5. `api/reviews/reviews.content-audit.ts`
6. `schema/moderation.prisma`: `ModerationRecord`, `AdminAuditLog`

**Touches:** almost every feature's data; `api/admin/admin.middleware.ts` is also used by analytics.

**Test:** `cd apps/api && node --import tsx --test src/modules/admin/admin.routes.test.ts src/modules/admin/operations/admin-operations.rules.test.ts src/modules/reviews/reviews.content-audit.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Require a reason for a decision | `api/admin/admin.validation.ts` | `parseListingDecision`, `parseProviderDecision` |
| What the AI is asked to flag | `api/reviews/reviews.content-audit.ts` | `auditReviewContent` |
| Which status a decision gives a listing | `api/admin/admin.service.ts` | `DECISION_STATUS` |
| A number on the overview page | `api/admin/admin.service.ts` | `overview` |
| Rows per page | `api/admin/admin.validation.ts` | `parsePage`, `MAX_LIMIT` |
| Record a new kind of action in the log | `api/admin/admin.audit.ts` | `AUDIT_ACTIONS`, `recordAudit` |

---

# Maisha

## Short-term venues and stays

A host lists a venue or stay with capacity, pricing, rules and extra charges.

**Open:** `/host/venues` and `/host/venues/new`

**Read in order**
1. `app/host/venues/new/page.tsx`, `web/venues/components/new-venue.tsx`
2. `web/venues/components/venue-form.tsx`, `web/venues/components/venue-form-state.ts`, `web/venues/components/venue-list.tsx`
3. `web/venues/venues.api.ts`
4. `api/venues/venues.routes.ts`
5. `api/venues/venues.validation.ts`, then `api/venues/venues.service.ts`
6. `schema/listings.prisma`: `ShortTermDetails`, `ListingExtraCharge`

**Touches:** media (cover photo), map (location picker), price coach, availability (`defaultWeeklyHours`), the listing page (`web/venues/components/short-term-facts.tsx`).

**Test:** no test file of its own. Run `pnpm --filter @rent-nest/api typecheck` and try the form.

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| A length limit (title, description, address) | `api/venues/venues.validation.ts` | `parseShortTermListing` |
| The same on the form | `web/venues/components/venue-form.tsx` | `minLength`, `maxLength` |
| How many rules, extras or amenities | `api/venues/venues.validation.ts` | `MAX_RULES`, `MAX_EXTRA_CHARGES`, `MAX_AMENITIES` |
| Which duration units a pricing unit allows | `api/venues/venues.validation.ts` | `DURATION_UNITS_BY_PRICING_UNIT` |
| The status after saving or submitting | `api/venues/venues.service.ts` | `nextStatus` |
| Hours a new venue starts with | `api/venues/venues.service.ts` | `defaultWeeklyHours` |

## Search, filters and favourites

Visitors search and filter listings; signed-in users save the ones they like.

**Open:** `/listings` and `/dashboard/saved`

**Read in order (search)**
1. `app/listings/page.tsx`
2. `web/search/components/search-filters.tsx`, `web/search/components/search-results.tsx`, `web/search/listing-search.ts`
3. `web/search/search.api.ts`
4. `api/search/search.routes.ts`, then `api/search/search.published-listings.ts`, `api/search/search.service.ts`

**Read in order (favourites)**
1. `web/favourites/components/favourite-button.tsx`, `web/favourites/components/favourites-provider.tsx`, `web/favourites/components/favourites-list.tsx`
2. `api/favourites/favourites.routes.ts`, then `api/favourites/favourites.service.ts`
3. `schema/discovery.prisma`: `Favorite`

**Touches:** the map uses the same search; every listing card shows the heart (`web/listings/components/listing-card.tsx`).

**Test:** `cd apps/api && node --import tsx --test src/modules/search/search.service.test.ts src/modules/search/search.routes.test.ts src/modules/favourites/favourites.routes.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Add a filter (API) | `api/search/search.service.ts` | `parseListingSearch` |
| Add it to the web address and the panel | `web/search/listing-search.ts` | `SINGLE_FILTERS`, `DRAWER_FILTERS` |
| Its input box | `web/search/components/search-filters.tsx` | `SearchFilters` |
| Add a sort order (API) | `api/search/search.service.ts` | `SORT_OPTIONS`, `ORDER_BY` |
| Its name in the dropdown | `web/search/listing-search.ts` | `SORT_LABELS` |
| Results per page | `api/search/search.service.ts` | `DEFAULT_PAGE_SIZE`, `MAX_PAGE_SIZE` |
| How many favourites are returned | `api/favourites/favourites.service.ts` | `MAX_FAVOURITES_RETURNED` |

## Notifications and email reminders

A bell shows notifications, and users set reminders that are emailed through Resend.

**Open:** the bell in the header, `/notifications`, `/dashboard/reminders`

**Read in order**
1. `web/notifications/notifications-bell.tsx`, `web/notifications/reminders-panel.tsx`
2. `web/notifications/notifications.api.ts`
3. `api/notifications/reminders.routes.ts`, then `api/notifications/reminders.validation.ts`
4. `api/notifications/notifications.service.ts`, `api/notifications/reminders.service.ts`, `api/notifications/reminders.email.ts`
5. `schema/notifications.prisma`: `Notification`, `Reminder`

**Touches:** bookings, inquiries and visits create notifications; reminders read upcoming visits, bookings and rent dates.

**Test:** `cd apps/api && node --import tsx --test src/modules/notifications/reminders.test.ts src/modules/notifications/notifications.service.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Longest reminder title or note | `api/notifications/reminders.validation.ts` | `MAX_TITLE`, `MAX_NOTES` |
| Add a reminder type (needs a migration) | `api/notifications/reminders.validation.ts` | `REMINDER_TYPES` |
| Email wording | `api/notifications/reminders.email.ts` | `COPY`, `formatReminderEmail` |
| Screen wording | `web/notifications/notifications.strings.ts` | `FEATURE4_STRINGS` |
| How many notifications load | `api/notifications/notifications.service.ts` | `MAX_NOTIFICATIONS_RETURNED` |
| How often the bell refreshes | `web/notifications/notifications-bell.tsx` | `REFRESH_MS` |
| Email retries | `api/notifications/reminders.service.ts` | `MAX_EMAIL_ATTEMPTS`, `processDueReminders` |

## AI chatbot

A chat bubble that answers questions and suggests real published listings.

**Open:** the chat button on any page

**Read in order**
1. `web/chatbot/chatbot-widget.tsx`, `web/chatbot/use-chat.ts`, `web/chatbot/chatbot-conversation.tsx`
2. `web/chatbot/chatbot.api.ts`
3. `api/chatbot/chatbot.routes.ts`, then `api/chatbot/chatbot.validation.ts`
4. `api/chatbot/chatbot.service.ts`
5. `api/chatbot/chatbot.criteria.ts` (reads the question), `api/chatbot/chatbot.listings.ts` (finds listings), `api/chatbot/chatbot.prompt.ts`, `api/chatbot/chatbot.gemini.ts`

No table of its own; it reads published listings.

**Touches:** listings, and the shared Gemini setup (`apps/api/src/core/gemini-config.ts`). The widget is placed in `app/layout.tsx`.

**Test:** `cd apps/api && node --import tsx --test src/modules/chatbot/chatbot.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| How the bot behaves or what it refuses | `api/chatbot/chatbot.prompt.ts` | `SYSTEM_PROMPT` |
| Longest message (both) | `api/chatbot/chatbot.validation.ts` | `MAX_MESSAGE_LENGTH`, `MAX_HISTORY_TURNS` |
| The same in the browser | `web/chatbot/chatbot.types.ts` | `MAX_MESSAGE_LENGTH`, `MAX_HISTORY_TURNS` |
| How many listings it is given | `api/chatbot/chatbot.listings.ts` | `MAX_CONTEXT_LISTINGS` |
| Teach it a new word for a category | `api/chatbot/chatbot.criteria.ts` | `CATEGORY_WORDS`, `PROPERTY_WORDS` |
| Which pages it may link to | `api/chatbot/chatbot.service.ts` | `ALLOWED_PAGES` |
| Wording in the chat window | `web/chatbot/chatbot.strings.ts` | `CHATBOT_STRINGS` |

---

# Extras outside the 16 features

| Extra | Page | Start reading at | Test |
|---|---|---|---|
| Experiences: seats and tickets | `/host/experiences` | `api/experiences/experiences.routes.ts`, `web/experiences/experiences.api.ts` | `apps/api/src/modules/experiences/experiences.validation.test.ts` |
| Test payments (SSLCommerz sandbox), described in [features/payments.md](features/payments.md) | `/checkout/[id]`, `/admin/refunds` | `api/payments/payments.routes.ts`, `api/payments/payments.checkout.ts`, `api/payments/payments.settlement.ts` | `apps/api/src/modules/payments/payments.rules.test.ts` |
| Host earnings | `/host/earnings` | `api/earnings/earnings.service.ts` | `apps/api/src/modules/earnings/earnings.rules.test.ts` |
| AI price coach | the listing forms | `api/price-coach/price-coach.service.ts`, `web/price-coach/ai-price-coach.tsx` | `apps/api/src/modules/price-coach/price-coach.service.test.ts` |
| Commute matching, a search filter | `/listings` ("Commute to") | `api/matching/matching.routes.ts`, `web/matching/components/commute-results.tsx` | `apps/api/src/modules/matching/matching.google-routes.test.ts` |

## Chat (guests and hosts)

One conversation per guest and listing, with contact details hidden until a booking is confirmed or both agree. How it works: [features/chat.md](features/chat.md).

**Open:** `/dashboard/inbox`, `/host/inbox`, `/admin/messages`

**Read in order**
1. `app/dashboard/inbox/page.tsx`
2. `web/messages/components/inbox-screen.tsx`, then `web/messages/components/chat-thread.tsx`
3. `web/messages/use-conversation.ts`, then `web/messages/messages.api.ts`
4. `api/messages/messages.routes.ts`
5. `api/messages/messages.send.ts`, then `api/messages/messages.deliver.ts`
6. `apps/api/src/core/contact-filter.ts`, then `apps/api/src/core/misconduct.ts`
7. `schema/messages.prisma`: `Conversation`, `Message`, `ContactShare`, `SafetyFlag`

**Test:** `cd apps/api && node --import tsx --test src/core/contact-filter.test.ts src/core/misconduct.test.ts`

**If you are asked to change…**

| Change | File | Look for |
|---|---|---|
| Messages in 5 minutes, new chats a day | `api/messages/messages.limits.ts` | `MESSAGES_PER_WINDOW`, `NEW_CONVERSATIONS_PER_DAY` |
| How long before the unread email | `api/messages/messages.emails.ts` | `UNREAD_MS` |
| Who counts as a repeat case | `api/messages/messages.admin.ts` | `HIDDEN_PER_DAY`, `MISCONDUCT_PER_WEEK` |
| The three ready questions | `web/messages/messages.strings.ts` | `READY_QUESTIONS` |
| Words that trigger the money warning | `api/messages/messages.serialize.ts` | `MONEY_WORDS` |

## Shared by the team

| Part | What it holds |
|---|---|
| `api/auth/`, `api/host/`, `web/host/`, `web/profile/` | sign-in, roles, becoming a host |
| `api/listings/`, `web/listings/` | what every listing type shares: the card, one listing, formatting |
| `apps/api/src/core/` | database, errors, rate limit, caches, ID checks |
| `apps/web/shared/` | API client, translations, small UI pieces |
| `web/shell/`, `web/dashboard/`, `web/landing/` | header, footer, dashboards, home page |
