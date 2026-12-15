# 06 - Short-Term Booking and Cancellation

**Project:** Rent & Nest
**Feature:** Short-Term Booking and Cancellation
**Assigned member:** Abdullah Al Kawsar
**Suggested filename:** `06-Short-term-booking.md`
**Status:** Policy decisions approved; implementation in progress
**Primary platforms:** Web and Expo mobile
**Target market:** Bangladesh
**Currency:** BDT
**Timezone:** Asia/Dhaka (UTC+6)

---

## 1. Feature Overview

The short-term booking feature allows an authenticated customer to request or make a booking for an eligible `SHORT_TERM` listing, track the booking, and cancel it according to an approved cancellation policy.

The provider must be able to view bookings for their own listings and approve or reject customer requests. Cancellation is not a destructive deletion: the system must preserve booking, cancellation, payment and audit history.

This specification covers:

- Availability-aware short-term booking.
- Customer booking requests and booking history.
- Provider booking requests and booking decisions.
- Customer- and provider-initiated cancellation.
- Booking expiry and cancellation records.
- Basic booking notifications.
- The relationship between booking status and payment.
- Web and mobile UI requirements.

This specification does not finalize online payment integration. Payment initiation and gateway callbacks are included only where booking state transitions depend on a successful payment.

## 2. Objectives

- Let customers book only published short-term listings.
- Prevent overlapping reservations according to the approved inventory policy.
- Keep all prices and business states authoritative on the backend.
- Give customers clear status and next actions.
- Give providers clear request and booking management workflows.
- Support cancellation without losing financial or operational history.
- Keep API behavior consistent across the Next.js web application and Expo mobile application.
- Enforce Clerk authentication and backend application-role authorization.

## 3. Scope

### 3.1 In Scope

- Check short-term listing availability.
- Submit a booking request.
- Confirm instant bookings if the approved instant-booking policy is met.
- Provider approval or rejection of non-instant requests.
- Customer booking list and booking detail views.
- Provider booking list and provider decision actions.
- Customer cancellation requests.
- Provider cancellation decisions where provider approval is required.
- Booking cancellation records.
- Expiration of unresolved booking requests or payment holds.
- Notifications for request, decision, cancellation and expiration events.
- Database-backed inventory protection.
- Tests for authorization, validation, availability, concurrency and state transitions.

### 3.2 Out of Scope

- Long-term inquiry or property visit workflows.
- Listing creation or provider listing CRUD.
- Final SSLCommerz account setup or unsupported payment-method confirmation.
- Raw card or other sensitive payment-data storage.
- Marketplace-owned properties or direct platform inventory.
- Provider-to-provider bookings.
- Arbitrary cancellation fee rules until explicitly approved.
- Google Calendar synchronization.
- Push-notification infrastructure unless the team approves a provider and device-token model.

## 4. Repository and Product Facts

### 4.1 Approved Implementation Decisions (2026-12-11)

- Providers must approve every booking request; instant booking is not used.
- Inventory is exclusive per listing. `PENDING_PROVIDER` and `CONFIRMED` bookings reserve the selected half-open period.
- No online payment is required or initiated by this implementation. An approved provider decision confirms the booking.
- Customers may cancel their own pending or confirmed booking before its start time. Cancellation is immediate, with no fees or refunds.
- Undecided requests expire after 24 hours. Confirmed bookings transition to `COMPLETED` after their end time.
- Notifications are persisted in-app only.
- Booking requires an active customer account; booking availability requires the listing provider to be verified.
- Weekly availability uses Sunday = 0 through Saturday = 6, matching JavaScript's day numbering.

These decisions replace the corresponding open policy questions below for this implementation scope.

The following points are confirmed from the current repository and project context:

| Area | Confirmed fact |
|---|---|
| Authentication | Clerk is the authentication provider and application users are mapped to `User.clerkUserId`. |
| Roles | `CUSTOMER`, `PROVIDER` and `ADMIN` application roles exist or are defined as the target authorization model. |
| Listing types | `ListingType` has `LONG_TERM` and `SHORT_TERM`. |
| Short-term details | `ShortTermDetails` has capacity, check-in/check-out times, minimum/maximum duration, duration unit and `instantBooking`. |
| Availability | `AvailabilityRule` and `BlockedPeriod` models exist. |
| Booking states | Prisma defines `PENDING_PROVIDER`, `AWAITING_PAYMENT`, `CONFIRMED`, `REJECTED`, `CANCELLED`, `EXPIRED` and `COMPLETED`. |
| Cancellation states | Prisma defines `REQUESTED`, `APPROVED`, `REJECTED` and `COMPLETED`. |
| Money | The proposed schema uses `Decimal(12,2)`, `BDT` currency and decimal-safe API serialization. |
| Payments | A payment model, payment event model and refund model exist in the proposed schema. |
| API prefix | Existing versioned business routes use `/api/v1`. |
| Existing implementation | Public listing routes and Clerk bootstrap/auth routes exist. There are no implemented booking routes or booking UI at this stage. |
| Testing | The API package currently has no test script or test files. |

The proposed Prisma schema and migrations must be validated against the actual repository before implementation. Do not treat proposed models as proof that schema changes or migrations have been applied.

## 5. User Roles

### 5.1 Customer

A customer can:

- View available short-term listings.
- Check available dates or time slots.
- Submit a booking request.
- View their own bookings and cancellation history.
- Cancel an eligible booking.
- Pay for an eligible booking if payment is in scope for that booking state.
- Submit a review only after the approved eligibility rule is satisfied.

A customer cannot:

- Set a booking price.
- Set booking status or payment status.
- Reserve another customer's inventory.
- View or cancel another customer's booking.
- Book a `LONG_TERM` listing through this feature.

### 5.2 Provider

A provider can:

- View bookings associated with their own listings.
- Approve or reject eligible pending booking requests.
- View or initiate approved cancellation workflows for their own listings.
- See inventory impact and booking status.

A provider cannot:

- Approve or modify a booking owned by another provider.
- Override customer identity, price or payment state.
- Cancel a completed booking without an approved policy and auditable decision.

### 5.3 Administrator

An administrator may perform explicitly approved support and moderation actions. Ordinary booking operations must not rely on admin bypasses.

## 6. Booking States

The existing `BookingStatus` enum is the baseline:

| Status | Meaning |
|---|---|
| `PENDING_PROVIDER` | A request is waiting for provider approval. |
| `AWAITING_PAYMENT` | Provider approval or instant eligibility requires payment before confirmation. |
| `CONFIRMED` | The booking is paid or otherwise accepted under an approved no-payment policy. |
| `REJECTED` | The provider rejected the request. |
| `CANCELLED` | The booking was cancelled under an approved workflow. |
| `EXPIRED` | The request or payment hold expired. |
| `COMPLETED` | The booked period ended and the booking lifecycle is complete. |

### 6.1 Proposed Initial State Flow

#### Provider-approval mode

`PENDING_PROVIDER -> AWAITING_PAYMENT -> CONFIRMED`

Alternative:

`PENDING_PROVIDER -> CONFIRMED`

if the team approves provider approval without payment before confirmation.

#### Instant-booking mode

`AWAITING_PAYMENT -> CONFIRMED`

or, if the approved policy does not require payment:

`CONFIRMED`

#### Terminal or rejection flows

`PENDING_PROVIDER -> REJECTED`

`PENDING_PROVIDER/AWAITING_PAYMENT/CONFIRMED -> CANCELLED`

`PENDING_PROVIDER/AWAITING_PAYMENT -> EXPIRED`

`CONFIRMED -> COMPLETED`

The following policies remain open and must be approved before implementation:

- Whether approval or payment comes first.
- Whether deposits or partial payments are supported.
- Which statuses reserve inventory.
- Whether listing inventory is exclusive or capacity-based.
- The instant-booking eligibility rule.
- Request expiry duration.
- Automatic completion timing.

## 7. Availability and Inventory

### 7.1 Availability Requirements

Availability must combine:

- A short-term listing's published status.
- The listing's `SHORT_TERM` type.
- Active availability rules.
- Explicit blocked periods.
- Existing non-terminal booking reservations.
- The listing's duration unit and configured minimum/maximum duration.
- Capacity for the approved capacity-based or exclusive-inventory model.

The frontend availability result is advisory. The Express API and database remain authoritative.

### 7.2 Concurrency Requirements

Booking creation must use a database transaction and database-backed concurrency protection.

For an exclusive listing:

- Two concurrent requests for overlapping periods must not create two active bookings.
- A booking that ends exactly when another booking starts may be allowed.
- Reservation status and transition rules must be reflected in the database constraint.

For a capacity-based listing:

- A concurrency-safe guest/count or unit allocation rule must be approved and implemented.
- A row-level constraint or transactional capacity calculation must prevent overbooking.

The existing proposed exclusion-constraint SQL in `docs/database-design.md` must not be applied until the reservation status set is approved.

### 7.3 Temporary Holds

If a booking state reserves inventory while payment or provider approval is pending, the hold must have an `expiresAt` timestamp and a server-side expiry mechanism.

Expired holds must transition reliably to `EXPIRED` and release inventory. Client-side timers must not perform the authoritative state transition.

## 8. Booking Creation

### 8.1 Entry Points

The feature should provide:

- A "Book" or "Request booking" action on short-term listing detail pages.
- A booking form for date and time or date range, based on the listing duration unit.
- A booking review/summary step before submission.
- A success state showing the booking reference and next action.

Long-term listing detail pages must not present this booking flow.

### 8.2 Request Fields

The booking request must contain only:

- `listingId`
- `startAt`
- `endAt`
- `guestCount`
- Optional idempotency key

The following must not be accepted from the client:

- Customer ID
- Provider ID
- Booking price
- Currency
- Booking status
- Payment status
- Reservation or discount data

If a listing uses calendar-day or night units, the API contract must define whether check-in/check-out local dates are converted to the start and end instants. The frontend must send ISO-8601 timestamps or well-defined date fields according to that contract.

### 8.3 Server Validation

The backend must validate:

- Authentication and application user mapping.
- Customer role and active account.
- UUID validity for listing and booking IDs.
- Short-term listing type.
- Published and eligible listing status.
- Verified or otherwise eligible provider state, according to the approved provider policy.
- `startAt < endAt`.
- Minimum and maximum duration.
- Guest count is positive and within capacity.
- Availability rules and blocked periods.
- Existing active reservations.
- Whether the listing supports instant booking.
- Payment state, if payment is required.

### 8.4 Authoritative Price

The backend must calculate and persist:

- `totalPrice`
- `currency`
- The relevant duration or number of units

Clients must not submit or modify price fields.

The calculation rule must use the listing price and duration unit. Promotions, taxes, deposits and platform fees are not included unless separately approved and modeled.

Return money values as decimal strings, for example `"2500.00"`, to avoid JSON floating-point precision loss.

## 9. Cancellation

### 9.1 Cancellation Roles

Customers may request cancellation for their own eligible booking.

Providers may approve or reject a cancellation request for bookings associated with their own listings.

The final booking state must be updated only after the approved state transition and, if applicable, refund rules.

### 9.2 Cancellation Record

Every cancellation decision must create or update a `BookingCancellation` record:

- `bookingId`
- `requestedBy`
- `reason`
- `status`
- `decisionNote`
- `requestedAt`
- `decidedAt`

The reason and decision note must be length-limited and must not expose secrets or sensitive user data.

### 9.3 Proposed Initial Policy

Before implementation, the team must approve:

- Cancellation window.
- Whether cancellation is automatic or provider-approved.
- Cancellation fees or whether cancellation is fee-free.
- Free-cancellation deadline.
- Refund percentage or fixed refund amount.
- Refund timing.
- Customer cancellation after provider approval.
- Provider-initiated cancellation.
- Whether no-show or past-start cancellation is allowed.
- Whether completed or expired bookings can be cancelled.

Until approval, do not implement fees or refunds based only on assumptions.

### 9.4 Recommended Policy Baseline

The following is a proposed baseline for approval, not a confirmed decision:

- Customer cancellation is allowed until a decided cutoff before `startAt`.
- A customer may cancel a request in `PENDING_PROVIDER` or `AWAITING_PAYMENT` directly.
- A confirmed booking cancellation creates a `REQUESTED` cancellation record.
- The provider can approve or reject confirmed-booking cancellation.
- Cancellation of a booking that has already started or completed is prohibited.
- A provider may reject a cancellation according to the approved policy, preserving the confirmed booking.
- Approved cancellation changes the booking to `CANCELLED` and releases inventory.
- Refund processing, when required, is separate and auditable.

## 10. Provider Booking Management

### 10.1 Provider List

Providers need a list of their own booking requests and confirmed bookings with:

- Booking reference.
- Customer display name or masked identity.
- Listing title.
- Start and end.
- Guest count.
- Total price.
- Booking status.
- Created timestamp.
- Next available action.

Sensitive customer contact details must not be included unless required by the approved customer/provider communication policy.

### 10.2 Provider Actions

For `PENDING_PROVIDER` bookings, providers may:

- Approve.
- Reject with an optional decision reason.

Provider actions must use transitions server-side and must not accept a client-supplied final booking status.

For cancellation requests, providers may:

- Approve.
- Reject with a decision note.

Provider actions must update the cancellation record and booking atomically.

## 11. Customer Booking Management

Customers need:

- A paginated booking list.
- Status filters.
- Booking detail view.
- Booking reference.
- Listing summary.
- Start and end in Asia/Dhaka.
- Guest count.
- Total price in BDT.
- Status and next action.
- Cancellation action with confirmation.
- Payment action when the payment policy requires it.

The UI must distinguish:

- Waiting for provider approval.
- Awaiting payment.
- Confirmed.
- Rejected.
- Cancelled.
- Expired.
- Completed.

## 12. Notifications

Use the existing `Notification` model for in-app notifications.

Minimum events:

- Booking request created: provider and customer notifications.
- Booking approved: customer notification.
- Booking rejected: customer notification.
- Payment required: customer notification.
- Payment success: customer and provider notifications.
- Booking cancellation requested: provider and customer notifications.
- Cancellation approved or rejected: customer and provider notifications.
- Booking expired: customer and provider notifications.
- Booking completed: customer and provider notifications.

Email delivery may use Resend, but it must not be the only source of truth. Email delivery failures must not alter booking state without a separate approved transactional workflow.

Push notifications are deferred until the team approves a provider and device-token model.

## 13. Proposed API Contract

API conventions and response envelopes must follow `docs/api-conventions.md` and the existing repository implementation.

The following routes are proposed and require implementation review:

| Method | Route | Authorization | Purpose |
|---|---|---|---|
| GET | `/api/v1/listings/:listingId/availability` | Public or protected according to policy | Query available periods or a period's availability |
| POST | `/api/v1/bookings` | Customer | Create a booking or provider-requested hold |
| GET | `/api/v1/bookings` | Customer | List the authenticated customer's bookings |
| GET | `/api/v1/bookings/:id` | Customer, provider or admin with ownership checks | Get booking detail |
| POST | `/api/v1/bookings/:id/cancellations` | Customer or provider with ownership checks | Request or initiate cancellation |
| POST | `/api/v1/provider/bookings/:id/approve` | Provider | Approve a pending booking |
| POST | `/api/v1/provider/bookings/:id/reject` | Provider | Reject a pending booking |
| GET | `/api/v1/provider/bookings` | Provider | List provider-owned bookings |
| POST | `/api/v1/provider/cancellations/:id/approve` | Provider | Approve a cancellation |
| POST | `/api/v1/provider/cancellations/:id/reject` | Provider | Reject a cancellation |

The route names may be changed to match the implementation's existing conventions. Response contracts must be documented in code and tests before broad client integration.

### 13.1 Common Success Shape

```json
{
  "success": true,
  "data": {}
}
```

### 13.2 Common Error Shape

```json
{
  "success": false,
  "error": {
    "code": "CODE",
    "message": "Human-readable message.",
    "details": []
  }
}
```

### 13.3 Suggested Error Codes

- `VALIDATION_ERROR`
- `UNAUTHENTICATED`
- `FORBIDDEN`
- `LISTING_NOT_FOUND`
- `NOT_SHORT_TERM_LISTING`
- `LISTING_NOT_AVAILABLE`
- `CAPACITY_EXCEEDED`
- `BOOKING_NOT_FOUND`
- `BOOKING_STATE_CONFLICT`
- `BOOKING_PERIOD_UNAVAILABLE`
- `CANCELLATION_NOT_ALLOWED`
- `CANCELLATION_NOT_FOUND`
- `CANCELLATION_ALREADY_DECIDED`
- `REQUEST_CONFLICT`
- `EXTERNAL_SERVICE_UNAVAILABLE`

The exact codes should be finalized with tests and shared client handling.

## 14. Web UI Requirements

### 14.1 Listing Detail

The short-term listing detail must include:

- Listing title, media, location, amenities and short-term details.
- Price and the correct duration unit.
- Capacity and supported guest count.
- Availability date/time controls.
- "Request booking" or "Book now" action.
- Loading, unavailable, validation and error states.
- Sign-in/redirection behavior for unauthenticated users.

The existing detail UI currently says "Sign in to enquire" for every listing and displays `/ month`, because it does not yet distinguish listing types. The implemented change must be listing-type-aware.

### 14.2 Booking Form

The form must:

- Use the listing's `durationUnit` for date/time inputs.
- Preload selected dates or pass context from listing discovery.
- Show guest count and capacity limits.
- Display an itemized summary where fees are approved.
- Show the server-calculated price before submission.
- Prevent duplicate submission and repeated mutation requests.
- Display inline validation and server conflict messages.

### 14.3 Booking Confirmation

The success state must show:

- Booking reference.
- Listing name.
- Period.
- Guest count.
- Total price.
- Current status.
- Next action.
- Links to booking detail and booking history.

### 14.4 My Bookings

Provide a dashboard/booking history view with:

- Status summary.
- Paginated list.
- Status filter.
- Empty state.
- Loading and API error states.
- Booking detail and cancellation actions.

### 14.5 Provider Requests

Provider UI must use protected provider routes and show:

- Pending requests.
- Confirmed bookings.
- Rejected or cancelled bookings.
- Approval/rejection confirmation dialogs.
- Cancellation-request decisions.
- Ownership checks and unauthorized states.

## 15. Mobile UI Requirements

The Expo mobile application must implement equivalent capability:

- Short-term listing detail.
- Native date/time selection.
- Capacity validation.
- Booking review and confirmation.
- Customer booking history and detail.
- Cancellation confirmation.
- Provider request and decision views.
- Loading, empty, error and offline-safe states.
- Native navigation to sign-in and back into the protected flow.

Do not copy hover-only or desktop-only interactions. Use React Native-compatible date/time and confirmation components.

## 16. Data and Schema Requirements

Before implementation, validate and, if needed, migrate these models:

- `Listing`
- `ShortTermDetails`
- `AvailabilityRule`
- `BlockedPeriod`
- `Booking`
- `BookingCancellation`
- `Payment`
- `PaymentEvent`
- `Refund`
- `Notification`

### 16.1 Required Constraints

At minimum, the implementation must enforce:

- Only short-term listings can enter this workflow.
- `startAt < endAt`.
- Guest count is positive.
- `totalPrice >= 0`.
- Currency is `BDT` for this feature.
- Booking status transitions follow the approved state machine.
- Cancellation records reference valid bookings and users.
- One active/cancellable state is controlled through application and database constraints.
- Database-backed overlap protection for the approved inventory model.
- Idempotency for retry-sensitive create and provider-decision operations.

## 17. Payment and Refund Boundary

Payment is a dependent integration, not an assumption within the booking feature.

The backend must:

- Initiate payments through the server.
- Use an approved gateway and supported methods.
- Verify callbacks or notifications before changing payment status.
- Use unique gateway event identifiers.
- Process callbacks idempotently.
- Never mark a booking paid based on a browser redirect alone.
- Never store raw card credentials.
- Keep payment and booking transitions atomic or safely recoverable.
- Keep refund records and audit history.

Client actions must never set paid, refunded or booking-confirmed status.

## 18. Security and Authorization

- Verify the Clerk token on every protected endpoint.
- Resolve the authenticated user through `User.clerkUserId`.
- Reject inactive or missing application users.
- Restrict booking creation to authenticated customers.
- Verify customer ownership for customer booking reads and cancellation.
- Verify provider ownership before provider booking or cancellation decisions.
- Verify listing is short-term and eligible.
- Validate route parameters, query parameters and JSON bodies.
- Rate-limit booking creation and provider decisions if appropriate.
- Do not return another user's personal or contact data.
- Log booking state and authorization decisions without logging tokens or secrets.
- Use idempotency keys for duplicate create and mutation attempts.

## 19. Validation and Edge Cases

The implementation must handle:

- Listing not found.
- Listing is long-term.
- Listing is not published.
- Listing has no short-term details.
- Provider is unverified or unavailable.
- Invalid or ambiguous date range.
- Past date or time.
- Minimum/maximum duration failure.
- Capacity exceeded.
- Blocked period overlap.
- Availability rule mismatch.
- Overlapping existing reservation.
- Concurrent booking attempts.
- Duplicate create requests.
- Duplicate cancellation requests.
- Cancellation outside the allowed window.
- Cancellation after start or completion.
- Provider attempts to act on another provider's booking.
- Provider approve/reject action on a terminal or changed state.
- Payment callback arriving more than once.
- Expired request or payment hold.
- Database, notification or external gateway failure.

## 20. Testing Requirements

The API package currently has no test runner or tests. The implementation should add focused test tooling rather than rely on manual verification only.

Minimum test coverage:

- Customer can create a valid short-term booking.
- Long-term listing cannot enter booking flow.
- Unpublished listing cannot be booked.
- Invalid date range is rejected.
- Guest count exceeds capacity is rejected.
- Minimum/maximum duration is enforced.
- Availability rules and blocked periods are enforced.
- Concurrent overlapping booking attempts cannot reserve inventory twice.
- Booking price is calculated by the server.
- Customer cannot read or cancel another customer's booking.
- Provider cannot approve another provider's booking.
- Provider approval and rejection create valid state transitions.
- Duplicate create/cancellation requests are idempotent.
- Cancellation is not allowed after the approved cutoff or completion.
- Cancellation approval and booking cancellation update atomically.
- Expired hold cannot remain active.
- Payment callback duplicates do not create duplicate effects.
- Browser redirect without verified payment does not confirm the booking.
- Notification creation does not change booking state independently.

Web/mobile tests should cover:

- Listing-type-aware detail actions.
- Date and guest validation.
- Loading, success and error states.
- Duplicate-submission prevention.
- Booking status visibility.
- Cancellation confirmation.
- Provider authorization and action states.

## 21. Open Decisions Required for Approval

The implementation must not silently assume the following:

| Decision | Required approval |
|---|---|
| Booking flow mode | Instant confirmation, provider approval, or context-specific rules |
| Inventory model | Exclusive periods or capacity-based allocation |
| Inventory statuses | Which booking states reserve inventory |
| Payment timing | Before or after provider approval |
| Deposit or partial payment | Whether supported and how amounts are calculated |
| Instant eligibility | Criteria on listing or provider level |
| Request expiry | Duration and reliable expiry job |
| Cancellation authority | Customer automatic, provider approval, or mixed rules |
| Cancellation cutoff | Minimum time before booking start |
| Cancellation fee/refund | Percentages, fixed amounts or fee-free policy |
| Refund timing | Immediate, gateway-dependent or provider-reviewed |
| Provider-initiated cancellation | Conditions and consequences |
| Completion | Automatic at end time or provider-confirmed |
| Notifications | In-app only or email/push delivery |
| Payment gateway | Final SSLCommerz adoption and supported Bangladesh methods |
| Review eligibility | Completed, paid, and/or confirmed booking conditions |

## 22. Recommended Implementation Sequence

1. Approve the open booking, inventory and cancellation decisions.
2. Add or validate the Prisma schema, SQL constraints and migration.
3. Implement booking availability as a read-only service.
4. Implement transaction-safe booking creation and idempotency.
5. Implement customer booking list/detail and cancellation.
6. Implement provider booking list, approval and rejection.
7. Implement expiry and completion jobs or scheduled workflows.
8. Implement payment initiation and callbacks if payment timing is approved.
9. Implement cancellation refunds if the refund policy is approved.
10. Add API tests and then web/mobile UI tests.
11. Update public short-term listing details and navigation.
12. Run typechecks/builds and review authorization and concurrency behavior.

## 23. Acceptance Criteria

- A customer can submit a valid booking for a published short-term listing.
- A long-term listing cannot be booked through this feature.
- The server calculates price and persists BDT currency.
- The server prevents guest-count, duration and availability violations.
- Concurrent booking attempts cannot create overlapping reservations under the approved inventory policy.
- Customer booking reads and cancellation are ownership-protected.
- Provider booking actions are ownership-protected.
- Provider decisions move bookings only through approved state transitions.
- Cancellation is represented in `BookingCancellation` and does not destroy booking history.
- Expired and completed states are transitioned by server-side workflows, not client timers.
- Payment and refund state changes, when implemented, require backend verification.
- Web and mobile flows handle loading, success, empty and error states.
- The implementation has focused passing tests for validation, authorization, concurrency and state transitions.
- No open policy is silently represented as a confirmed implementation requirement.

## 24. Finalization Checklist

Before marking this specification finalized:

- [ ] Open booking policy decisions are resolved.
- [ ] Inventory model and database protection are approved.
- [ ] Payment timing and gateway scope are approved.
- [ ] Cancellation and refund policy are approved.
- [ ] API route and response contracts are agreed.
- [ ] Web and mobile screen behavior is approved against Figma.
- [ ] Data migration and test approach are reviewed.
- [ ] The assigned member confirms the feature scope and implementation plan.
