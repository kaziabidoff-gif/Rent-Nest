# 13 — Date, Time-Slot and Availability Engine (Module 3)

**Owner:** Kazi Abiduzzaman · **Branch:** `feature/13-availability-time-slot-engine`
**Status:** Spec approved for implementation (decisions in §4 are PROPOSED until the team reviews)
**Timezone:** `Asia/Dhaka` (UTC+6, no daylight saving) · **Currency:** BDT
**Reads with:** `06-short-term-booking.md`, `07-long-term-inquiries-visits.md`, `docs/database-design.md` §5 (time rules), `12-ui-ux-design-system.md`

---

## 1. Goal

Let a **host** say when a listing can be booked or visited, and let a **customer** see that availability in a calendar and pick a date or time slot that is guaranteed to be valid, instead of typing a date and finding out afterwards.

The engine is the single source of truth for "is this period open?". The booking and visit services, the public calendar, and the host calendar all use it, so they cannot disagree.

## 2. What is wrong today (verified in the repository, 2026-12-19)

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| P1 | **Nothing writes `availability_rules` or `blocked_periods`.** No route, service, seed or form creates a row. | `grep` of `apps/api/src`, `prisma/seed.ts`, `apps/web` finds only reads | A published short-term listing answers "no published availability schedule" to every request; long-term visits fail the same way. Booking cannot work end to end. |
| P2 | Customers enter free-form `datetime-local` values and wait for a server verdict. | `features/bookings/components/booking-actions.tsx`, `features/visits/components/visit-request.tsx` | Trial-and-error; no view of what is free. Baymard's date-picker research names unclear availability as the main cause of abandonment, and found a clear visual hierarchy of dates then times works best. |
| P3 | Host **Calendar** tab is a "Coming soon" placeholder. | `app/host/calendar/page.tsx` | Hosts have no way to manage availability or see bookings by date. |
| P4 | Time-zone maths is duplicated and hard-coded in two places. | `availability/time-rules.ts`, `bookings/rules.ts` | Easy to drift; no test for month edges. |
| P5 | Confirmed bookings cannot be added to a personal calendar. `architecture-context.md` §10 puts Google Calendar in scope and leaves the workflow to this spec. | — | Users miss stays. |

## 3. Research summary and how it shaped the design

- **Calendar semantics (WAI-ARIA APG date picker + grid pattern):** the calendar is a `grid` of day buttons; arrow keys move by day/week, Page Up/Down by month, Home/End to week start/end; Enter/Space selects; focus is **roving** (one tab stop); Esc closes a dialog and returns focus; the focused day and month are announced. We follow this exactly.
- **Availability must be visible, not discovered** (Baymard): unavailable days are shown in the grid with a state, never hidden; a legend explains states; state is never colour-only (icon/pattern + text label for screen readers); clicking an unavailable day explains why instead of doing nothing.
- **Progressive disclosure** (Laws of UX: Hick, Miller): one decision at a time — dates → time → guests → summary. A running summary with the **server-calculated** price stays visible.
- **Fitts and touch:** day cells and slots are ≥ 44 × 44 px; the primary action sits in the thumb zone on phones.
- **Time:** instants are stored as `TIMESTAMPTZ`; wall-clock rules as `TIME` in Dhaka; day-of-week 0 = Sunday … 6 = Saturday (the convention already in the API). Bangladesh has no DST, so a fixed +06:00 offset is correct and testable.
- **Concurrency:** the UI is advisory. The PostgreSQL exclusion constraint on bookings (`20261211000000_short_term_booking_safety`) stays the final guard; on conflict the UI refreshes the calendar and says the time was just taken.
- **Calendar export:** an `.ics` file (RFC 5545: `UID`, `DTSTAMP`, `DTSTART`, `DTEND`, `SUMMARY`) works with every calendar app; the Google Calendar template link (`action=TEMPLATE&text&dates&details&location`) opens "add event" with no sign-in or OAuth.

## 4. Decisions

| # | Decision | Reason |
|---|---|---|
| D1 | **No database migration.** Slot length, booking window and notice use constants in `availability/engine-config.ts`; weekly rules and blocks use the two existing tables. | Unapplied migrations have already blocked Feature 11 on the shared database. A zero-migration slice can be verified and shipped. Per-listing buffer/notice columns are a documented follow-up. |
| D2 | **Two booking modes, chosen from `ShortTermDetails.durationUnit`:** `HOUR` → **slots** (pick a day, then a time); `DAY`/`NIGHT` → **stay** (pick a check-in date and a check-out date). | Matches how venues and stays are really booked; keeps each UI small. |
| D3 | **Slots.** Step = `sessionDurationMinutes` when set (one slot = one booking), otherwise 60 min. Slot starts are aligned to the opening window's start. Hourly listings without a fixed session let the guest extend over consecutive free slots within `minimumDuration`..`maximumDuration`. | Prevents odd gaps; every offered slot is bookable. |
| D4 | **Stays.** A date is an *occupied unit* `[date@check-in, date+1@check-out)`. Defaults when unset: nights 14:00→12:00, days 00:00→00:00. A range is valid only if every unit in it is free and open. **Turn-over days work naturally** (check-out 12:00 and next check-in 14:00 do not overlap). | Standard hospitality semantics; no special cases. |
| D5 | **Weekly hours** per listing: up to 4 windows per weekday, `HH:mm`, start < end, no overlap. An end of `23:59` means "until midnight" (the `TIME` column cannot hold `24:00`). For stays, a weekday is open when it has at least one available window. | Simple mental model for hosts. |
| D6 | **Blocked periods** are whole-day or timed ranges. A host **cannot block over a pending or confirmed booking** (409 with the number of bookings). | No silent breaking of promises. |
| D7 | **Booking window:** a start must be in the future and no more than **365 days** ahead (server-enforced). | Bounds calendar queries and prevents far-future spam. |
| D8 | **Visits reuse the engine** (60-minute slots, long-term listings, same weekly hours). | Same problem (P1), same component. |
| D9 | **Calendar export = `.ics` download + "Add to Google Calendar" link** for confirmed bookings. **No Google OAuth sync** in this version. | Two-way sync needs sensitive-scope verification, token storage and refresh; the export covers the real need safely. Recorded as follow-up. |
| D10 | A listing with **no weekly hours is "not open for booking"**, shown plainly to guests ("The host has not opened dates yet") and as a nudge to the host ("Set your weekly hours"). One-click presets are offered; nothing is created silently. | No hidden defaults. |

## 5. Roles and flows

### 5.1 Host — set up (entry: Host → Calendar, or the nudge on a listing row)
1. Choose a listing (short-term and long-term listings are both listed; long-term = "visiting hours").
2. **Weekly hours** tab: seven rows, each an Open/Closed switch and up to 4 time windows. Presets: *Every day 09:00–21:00*, *Weekdays only*, *Copy Monday to all days*, *Clear*. Save is one explicit button; unsaved changes are flagged; validation is inline.
3. **Calendar** tab: month view with each day showing counts (confirmed / pending / blocked). Selecting a day opens a side sheet listing bookings (link to the booking) and blocks. **Block dates** opens a dialog (date range, optional time range, reason); conflicts are explained, not just refused.
4. **Blocked dates** list below the calendar with Remove.

### 5.2 Customer — book a short-term listing (entry: listing detail)
1. **Slots mode:** month calendar → select a day → time-slot chips grouped Morning / Afternoon / Evening (booked slots shown struck-through with the text "Booked") → duration stepper when allowed → guests → summary.
2. **Stay mode:** month calendar in range mode: first click = check-in, second = check-out; valid check-outs are highlighted, others dimmed with a reason; nights count and price update live.
3. Summary shows server price (`/availability`), the 24-hour approval note, and **Request to book**. Success state links to the booking.
4. On a conflict (409) the calendar reloads, the selection clears and a message explains.

### 5.3 Customer — after confirmation
Booking detail shows **Add to calendar**: *Google Calendar* (new tab) and *Download .ics*.

### 5.4 Customer — request a visit (long-term)
Same calendar and 60-minute slot chips instead of a free-form date-time input.

## 6. Engine design (backend)

Pure module `apps/api/src/modules/availability/` (no database access; fully unit-tested):

| File | Responsibility |
|---|---|
| `dhaka-time.ts` | `dateKey`, `instantFor(dateKey, minutes)`, `weekdayOf(dateKey)`, month helpers, all +06:00 maths in one place |
| `engine-config.ts` | `MAX_ADVANCE_DAYS = 365`, `DEFAULT_SLOT_MINUTES = 60`, default check-in/out times |
| `rules.ts` | weekly rule normalisation (`TIME` ↔ minutes, `23:59` → 1440) and `isOpenAt` / `windowsFor(dateKey)` |
| `slots.ts` | `buildDaySlots(...)` → slot list with status `AVAILABLE | BOOKED | BLOCKED | PAST` |
| `calendar.ts` | `buildMonthCalendar(...)` → per-day status for slots and stay modes |
| `validation.ts` | weekly-hours and blocked-period request validation |
| `ics.ts` | RFC 5545 text (escaping, 75-octet folding, CRLF) and Google link builder |
| `service.ts` | Prisma access: public calendar/slots, provider rules/blocks/agenda |
| `routes.ts` | thin Express handlers |

`bookings/service.ts#checkAvailability` and `visits/service.ts` call the engine, so the validation a guest sees in the calendar is the validation the server applies on submit. `time-rules.ts` becomes a thin re-export of the engine for compatibility (`23:59` treated as midnight).

### 6.1 Day status values
`AVAILABLE` · `LIMITED` (some slots left) · `FULL` · `BLOCKED` · `CLOSED` (weekday not open) · `PAST` · `OUT_OF_RANGE` (beyond 365 days) — stays use `AVAILABLE | BOOKED | BLOCKED | CLOSED | PAST | OUT_OF_RANGE`.

## 7. API (all under `/api/v1`, JSON envelope `{ success, data | error }`)

Public (rate limited 60/min/IP, `Cache-Control: no-store`):

| Method | Route | Purpose |
|---|---|---|
| GET | `/listings/:id/calendar?month=YYYY-MM` | Mode, unit, limits, check-in/out times and the month's day states |
| GET | `/listings/:id/slots?date=YYYY-MM-DD` | Slots for one day (`slotMinutes`, `startAt`, `endAt`, `status`) |
| GET | `/listings/:id/availability?startAt&endAt` | **Existing.** Advisory validation and server price |

Authenticated:

| Method | Route | Who | Purpose |
|---|---|---|---|
| GET | `/provider/listings/:id/availability` | owner provider | Weekly hours and upcoming blocks |
| PUT | `/provider/listings/:id/availability/weekly` | owner provider | Replace weekly hours in one transaction |
| POST | `/provider/listings/:id/availability/blocked` | owner provider | Add a block (409 `BLOCK_CONFLICTS_BOOKING`) |
| DELETE | `/provider/listings/:id/availability/blocked/:blockId` | owner provider | Remove a block |
| GET | `/provider/availability/agenda?month=YYYY-MM[&listingId]` | verified provider | Bookings and blocks for the host calendar |
| GET | `/bookings/:id/calendar.ics` | booking customer or its provider | iCalendar file (confirmed bookings only) |

Authorization is resolved on the server from the Clerk session; listing ownership is checked in the service. No client-supplied user id, price or status is trusted.

Error codes: `VALIDATION_ERROR` 400 · `FORBIDDEN` 403 · `LISTING_NOT_FOUND` 404 · `BLOCK_CONFLICTS_BOOKING` 409 · `BOOKING_PERIOD_UNAVAILABLE` 409 · `RATE_LIMITED` 429.

## 8. Web UI (apps/web, `features/availability/`)

**Components**
- `month-calendar` — `role="grid"`, roving tabindex, arrow/Page/Home/End keys, `aria-selected` and `aria-disabled`, each cell labelled "Saturday 26 December 2026, available" (and the reason when not), single and range modes, month header as a live region, legend, skeleton while loading, previous-month button disabled in the past.
- `slot-picker` — radio group of chips, ≥ 44 px, grouped by part of day, booked/blocked chips disabled with visible text, empty state ("No times left on this day — try another"), error state with Retry.
- `booking-panel` — replaces the date inputs in `BookingActions` (same POST and idempotency code), sticky on desktop.
- `weekly-hours-editor`, `host-month-calendar`, `block-dialog`, `agenda-sheet`.
- `add-to-calendar` — Google link and `.ics` download.

**Design rules (from spec 12 and `ui-context.md`):** brand tokens only; white card surfaces; Forest Green for selection; Warm Sand sparingly for "limited"; status never by colour alone; motion ≤ 400 ms on transform/opacity with reduced-motion fallback; light and dark; English and Bangla (`shared/i18n`); no horizontal overflow at 320 px; loading, empty, error and success states for every fetch; destructive actions confirmed.

**Accessibility:** WCAG 2.2 AA; visible focus ring; 44 px targets; announcements through `aria-live="polite"`; focus returns to the trigger after dialogs; month change announced; keyboard instructions available through a help text linked by `aria-describedby`.

## 9. Security and data rules
- Verify ownership (`listing.provider.userId`) on every provider route; deny verified-provider-only actions to others.
- Validate every parameter (UUIDs, `YYYY-MM`, `YYYY-MM-DD`, `HH:mm`, ISO instants, array sizes); reject windows that overlap, are reversed or exceed limits.
- The `.ics` route returns data only to the booking's customer or its provider; user text is escaped.
- Public endpoints expose no customer data, only anonymous "booked/blocked" states.
- Exclusion-constraint conflicts and serialisation failures map to 409, never 500.

## 10. Edge cases (each has a test)
Month with 28/29/30/31 days; first/last weekday offsets (week starts Saturday in Bangladesh — **display week starts on Saturday**, `Sat` first); today partly in the past; window ending 23:59; booking that ends exactly when the next starts; blocked period spanning months; weekly rule closed on a weekday inside a stay; stay longer than `maximumDuration`; two guests racing for one slot; listing unpublished mid-session; empty weekly hours; a host removing a block that overlaps nothing; Bangla digits displayed but ASCII sent to the API.

## 11. Test plan
- Engine unit tests (`node:test`): Dhaka time, rules, slots, month calendars, turn-over, blocked, past, range, validation, `.ics` folding/escaping, Google link.
- API route tests with an injected fake database for authorization and validation paths.
- Web unit tests for calendar grid maths and range validity (pure functions).
- `pnpm -r typecheck`, `pnpm --filter @rent-nest/web lint`, API and web test runs reported with real output.
- Browser run (headless Chrome) of the public calendar, the host editor and a 320 px layout; database-backed flows are listed as **not run** unless a safe database is available.

## 12. Phases
1. Engine core + tests (no I/O).
2. Public calendar/slots endpoints; refactor booking and visit services onto the engine.
3. Provider endpoints (weekly, blocks, agenda) + tests.
4. Customer UI: calendar, slot picker, booking panel, visit picker.
5. Host UI: Calendar page, weekly editor, block dialog.
6. Calendar export (`.ics`, Google link).
7. i18n, a11y pass, docs, progress tracker.

## 13. Acceptance checklist
- [ ] A host can set weekly hours and block dates; both persist and show again after reload.
- [ ] A guest sees open, limited, full, blocked and closed days; unavailable days explain why.
- [ ] Slots mode: only valid slots can be chosen; the price shown is the server's.
- [ ] Stay mode: only valid check-outs can be chosen; turn-over day works.
- [ ] Blocking over a booking is refused with a clear message.
- [ ] Two simultaneous requests for one slot: one succeeds, the other sees "just booked".
- [ ] Visit request uses the same calendar and slots.
- [ ] Confirmed bookings export to `.ics` and open in Google Calendar with the correct Dhaka times.
- [ ] Keyboard-only run works; screen-reader labels present; 44 px targets; no overflow at 320 px; EN and BN; light and dark.
- [ ] No migration is required; typecheck, lint and tests pass with reported output.

## 14. Out of scope / follow-ups
Google OAuth two-way sync; per-listing buffer and minimum-notice columns; recurring blocks ("every Friday"); seasonal pricing; payment holds; mobile (Expo) calendar UI; time-zone selection for non-Dhaka listings.
