# 06 — Short-Term Booking and Cancellation

**Status:** Implementation in progress  
**Currency:** BDT  
**Timezone:** Asia/Dhaka (UTC+6)

## Approved workflow decisions

- Every request requires provider approval; instant booking is not enabled by this workflow.
- Inventory is exclusive per listing. `PENDING_PROVIDER` and `CONFIRMED` periods reserve the listing.
- No payment initiation, cancellation fee, or refund processing is included.
- Customers may cancel their own pending or confirmed booking before its start time. Cancellation is immediate and fee-free, with a persisted `BookingCancellation` history record.
- Provider-approval requests expire after 24 hours. Confirmed bookings become completed after the end time.
- In-app notifications use the existing `Notification` model.
- Booking requires an active customer. A listing must be published, short-term, and owned by a verified provider.

## Reused data and availability

The implementation uses the existing `Listing`, `ShortTermDetails`, `AvailabilityRule`, `BlockedPeriod`, `Booking`, `BookingCancellation`, and `Notification` models. Weekly availability uses Sunday = 0 through Saturday = 6 and Asia/Dhaka local time. Availability reads are advisory; booking insertion is protected by a PostgreSQL exclusion constraint for half-open active reservation ranges.

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/listings/:listingId/availability?startAt=&endAt=` | Check schedule, blocked periods and active bookings; return server-calculated total |
| POST | `/api/v1/bookings` | Create an idempotent customer booking request |
| GET | `/api/v1/bookings` | List the authenticated customer's bookings |
| GET | `/api/v1/bookings/:id` | Read an owned booking and cancellation history |
| POST | `/api/v1/bookings/:id/cancellations` | Cancel an eligible customer booking and notify both parties |
| GET | `/api/v1/bookings/provider` | List verified provider's booking history and customer names |
| POST | `/api/v1/bookings/:id/approve` | Confirm an owned provider's pending request |
| POST | `/api/v1/bookings/:id/reject` | Reject an owned provider's pending request |

All protected routes resolve the Clerk subject to an active application user. User IDs, listing prices, currency, and status are never accepted as authoritative create fields.

## Database migration

`apps/api/prisma/migrations/20261211000000_short_term_booking_safety/migration.sql` adds idempotency-key uniqueness, valid-period and nonnegative-total checks, and a PostgreSQL GiST exclusion constraint that prevents overlapping pending or confirmed bookings. It also checks blocked-period range validity.

## Verification remaining

Focused rule tests, API/web typechecks, and builds should run before completion. Database-backed authorization, notification, migration, and concurrent booking tests require a non-production PostgreSQL database and Clerk test sessions. Do not apply this migration to production as part of local implementation.
