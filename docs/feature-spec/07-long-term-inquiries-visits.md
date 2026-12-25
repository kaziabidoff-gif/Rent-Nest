> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# 07 — Long-Term Rental Inquiries and Visits

**Status:** Implementation in progress; web and API flows added 2026-12-16  
**Timezone:** Asia/Dhaka (UTC+6)

## Confirmed implementation rules

- Only published `LONG_TERM` listings with a verified provider accept inquiries and visit requests.
- Customers and providers use the existing Clerk identity mapping and application roles.
- `RentalInquiry` and `InquiryMessage` store inquiry threads; `Notification` stores in-app events.
- A visit is a one-hour appointment. Its requested time must fit the listing's existing weekly availability rules and not overlap a blocked period.
- Visit availability and schedule use Asia/Dhaka local time. The API stores instants in PostgreSQL `TIMESTAMPTZ`.
- Pending visit requests reserve the provider's time. PostgreSQL advisory transaction locks serialize schedule checks and creates/changes for each provider.
- Customer cancellation and rescheduling requests wait for provider action. Cancelling an unconfirmed visit request also waits for provider action.
- Visit changes are preserved in `PropertyVisitEvent` history. A visit is confirmed only after provider approval.
- Notifications are in-app only. Google Calendar synchronization and mobile UI are not implemented by this feature.

## API

All endpoints use `/api/v1` and the common `{ success, data }` / `{ success: false, error }` envelope.

| Method | Route | Purpose |
|---|---|---|
| POST | `/inquiries` | Create a customer inquiry and notify its provider |
| GET | `/inquiries` | List the authenticated customer's inquiries |
| GET | `/inquiries/:id` | Read an owned inquiry and message history |
| POST | `/inquiries/:id/messages` | Add an authorized customer/provider message |
| GET | `/inquiries/provider` | List verified provider's inquiries |
| PATCH | `/inquiries/provider/:id/status` | Mark `RESPONDED` or `CLOSED` |
| GET | `/visits/availability?listingId=&scheduledAt=` | Check listing hours, blocked dates and provider conflicts |
| POST | `/visits` | Request a visit; accepts `Idempotency-Key` |
| GET | `/visits` | List customer visits |
| GET | `/visits/:id` | Read owned visit and status history |
| POST | `/visits/:id/request-reschedule` | Request a new time |
| POST | `/visits/:id/request-cancellation` | Request cancellation |
| POST | `/visits/:id/accept-proposal` | Accept provider's proposed time |
| POST | `/visits/:id/reject-proposal` | Keep the current time |
| GET | `/visits/provider` | List verified provider's appointments |
| POST | `/visits/provider/:id/approve` | Confirm a request or accept a reschedule |
| POST | `/visits/provider/:id/reject` | Decline a request or reschedule |
| POST | `/visits/provider/:id/propose` | Propose an alternative time |
| POST | `/visits/provider/:id/cancellation/approve` | Approve cancellation |
| POST | `/visits/provider/:id/cancellation/reject` | Decline cancellation |
| POST | `/visits/provider/:id/complete` | Mark an elapsed appointment complete |

## Database changes

- Extend `VisitStatus` for reschedule and cancellation requests/proposals.
- Add optional `requestKey`, proposed time, and previous-state fields to `PropertyVisit`.
- Add append-only `PropertyVisitEvent` records for transition history.
- Add unique request-key and visit-history indexes.
- Migration: `20261216000000_long_term_inquiries_visits`.

## Verification and remaining work

- API unit tests cover weekly availability checks in Asia/Dhaka.
- Workspace typecheck and production build are required before completion.
- API and browser/database integration tests remain dependent on an available non-production PostgreSQL database and Clerk test session.
- Apply and verify the migration against a non-production database before enabling these routes in a deployed environment.
