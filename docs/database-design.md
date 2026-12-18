# Rent & Nest — Final Database Specification

**Status:** Proposed logical design and Prisma schema draft  
**Project:** CSE471 — System Analysis and Design, Fall 2026  
**Target market:** Bangladesh  
**Database:** PostgreSQL (Neon preferred)  
**ORM:** Prisma  
**Last updated:** 2026-12-07

> This document incorporates the team's latest explicit decisions. It is a design artifact, not evidence that the schema has been deployed or validated against the repository.

## 1. Finalized decisions

| Decision | Value | Status |
|---|---|---|
| Long-term rental workflow | Inquiry and property visits; no long-term payment processing in this initial database scope | Decided by user |
| Online payment scope | Short-term bookings only | Decided by user |
| Currency | BDT | Decided by user |
| Application timezone | Asia/Dhaka (UTC+6) | Decided by user |
| Database | PostgreSQL | Project baseline |
| ORM | Prisma | Project baseline |
| Authentication | Clerk; application user/profile data in PostgreSQL | Project baseline |
| Media storage | Cloudflare R2; database stores metadata and object keys | Project baseline |
| API | Shared Express/Node.js TypeScript backend for web and mobile | Project baseline |
| Payment gateway | SSLCommerz is the initial candidate in architecture context; final integration details remain open | Open |

**Scope precedence:** An earlier project overview describes long-term online and cash rent payments. The latest explicit database decision narrows the initial payment scope to short-term bookings only. Long-term payment processing is therefore excluded from this initial schema, and should be introduced later through a reviewed migration if the team changes scope.

## 2. System architecture and ownership

- **Next.js web and Expo mobile:** client applications; neither is authoritative for prices, roles, booking state or payment state.
- **Express API:** authentication verification, authorization, validation, business rules, booking orchestration and payment verification.
- **PostgreSQL:** source of truth for application and business records.
- **Prisma:** data access, model definitions and migrations.
- **Clerk:** authentication identity. `User.clerkUserId` maps the Clerk identity to the application user.
- **Cloudflare R2:** binary media and document storage. PostgreSQL stores object keys and metadata, not the file bytes.
- **Payment gateway:** backend-initiated and backend-verified transactions. Store gateway references and event metadata, never raw card credentials.
- **Gemini:** server-side assistive AI. AI output must not directly authorize or publish business data.

## 3. Domain modules and tables

| Module | Tables | Purpose |
|---|---|---|
| Identity | `users`, `user_roles` | Application identity and role assignments |
| Provider | `provider_profiles` | Provider business details, verification and the host application (`hosting_types`, `bio`, `city`, `area`, `submitted_at`, `reviewed_at`; `submitted_at` null = auto-created, never applied) |
| Listings | `listings`, `long_term_details`, `short_term_details` | Shared listing data and type-specific attributes |
| Media | `listing_media` | R2 file references and ordering |
| Amenities | `amenities`, `listing_amenities` | Reusable amenity catalogue and many-to-many relation |
| Discovery | `favorites`, `search_history` | Saved listings and optional search history |
| Availability | `availability_rules`, `blocked_periods` | Weekly opening rules and exceptional blocked periods |
| Short-term booking | `bookings`, `booking_cancellations` | Booking lifecycle and cancellation requests |
| Long-term inquiry | `rental_inquiries`, `inquiry_messages`, `property_visits` | Customer-provider inquiry and visit scheduling |
| Payment | `payments`, `payment_events`, `refunds` | Short-term booking payment lifecycle |
| Trust | `reviews`, `moderation_records`, `admin_audit_logs` | Reviews, listing moderation decisions and the append-only log of every admin action (`admin_id`, `action`, `target_type`, `target_id`, `summary`, `metadata`) |
| Communication | `notifications`, `notification_preferences` | In-app notification records and delivery preferences |
| AI | `ai_activity_logs` | Minimal metadata about AI-assisted operations |

Provider analytics should initially be computed from source records (listings, bookings, inquiries and payments). Avoid maintaining a second, potentially inconsistent source of truth unless performance later requires materialized summaries.

## 4. Entity relationship summary

- `User` 1—0..1 `ProviderProfile`
- `User` 1—many `UserRoleAssignment`
- `ProviderProfile` 1—many `Listing`
- `Listing` 1—0..1 `LongTermDetails`
- `Listing` 1—0..1 `ShortTermDetails`
- `Listing` 1—many `ListingMedia`
- `Listing` many—many `Amenity` through `ListingAmenity`
- `User` many—many `Listing` through `Favorite`
- `Listing` 1—many `AvailabilityRule` and `BlockedPeriod`
- `Listing` 1—many `Booking`; each booking belongs to one customer
- `Booking` 1—many `Payment` attempts; each payment can have many gateway events and refunds
- `Listing` 1—many `RentalInquiry`; each inquiry belongs to one customer and can have messages and visits
- `Listing` 1—many `Review`; a review may reference an eligible completed booking
- `User` 1—many `Notification`
- `Listing` 1—many `ModerationRecord`
- `User` (admin) 1—many `AdminAuditLog`

## 5. Core business rules

### Users and authorization
1. Verify Clerk tokens in Express; do not accept a client-provided user ID as proof of identity.
2. Resolve the Clerk subject to `users.clerk_user_id` on the server.
3. Roles are application authorization data. A role assignment must not be granted solely because a client sends a role value.
4. Every provider-owned listing, inquiry, visit, booking action and moderation operation must enforce resource ownership and role authorization in the service layer.

### Listings
1. A listing has one `listing_type`: `LONG_TERM` or `SHORT_TERM`.
2. A long-term listing should have a `long_term_details` row and no `short_term_details` row.
3. A short-term listing should have a `short_term_details` row and no `long_term_details` row.
4. Create/update the listing and its matching details in one transaction.
5. Only published, eligible listings should appear in public discovery.
6. The provider must be verified before publishing, subject to the final provider policy.

The one-to-one detail tables are represented in Prisma. Cross-table consistency between `listing_type` and the correct details row must be enforced in the service transaction (or with database triggers if the team requires database-only enforcement).

### Long-term rental
1. Customers can send inquiries about long-term listings.
2. Providers can respond through inquiry messages and manage inquiry status.
3. Customers can request property visits; providers approve, reject or cancel them.
4. No `Payment` record should be created for a long-term listing in this initial scope.
5. Any future long-term rent/deposit workflow requires a separately approved schema extension.

### Short-term bookings
1. Only short-term listings can be booked.
2. `start_at` must be earlier than `end_at`; guest count must be positive and within listing capacity where capacity is configured.
3. The server calculates the authoritative price and persists a snapshot in `total_price` and `currency`.
4. A client-side availability check is advisory only.
5. Booking creation and any temporary inventory hold must use a database transaction and concurrency protection.
6. The team must decide which states reserve inventory. A suggested initial protected set is `PENDING_PROVIDER`, `AWAITING_PAYMENT`, and `CONFIRMED`, but this is **OPEN** because provider approval and payment timing rules are not finalized.
7. Expired holds must transition to `EXPIRED` through a reliable backend job or workflow; do not rely on a client timer.
8. Cancellation decisions and refunds must follow an approved policy.

### Payments
1. Payments belong to short-term bookings only in this version.
2. Store amounts as `DECIMAL(12,2)` and currency as `BDT`.
3. Initiate and verify transactions on the backend.
4. Verify gateway callbacks/notifications using the gateway's official validation flow.
5. Use unique gateway event IDs and idempotent processing to prevent duplicate processing.
6. Do not mark a booking paid based only on a browser redirect or client assertion.
7. Do not store card numbers, CVV or other raw card credentials.
8. The exact gateway, supported payment methods, payment timing, partial payments and refund rules remain open.

### Time and timezone
1. Persist event instants in PostgreSQL `TIMESTAMPTZ` and Prisma `DateTime @db.Timestamptz(6)`.
2. Treat `Asia/Dhaka` as the application/business display timezone.
3. Convert local date/time input to an unambiguous instant at the API boundary; return ISO-8601 timestamps with offsets or UTC.
4. Use PostgreSQL `DATE` for calendar-only values such as `available_from`.
5. Weekly availability uses local wall-clock `TIME`; its interpretation is in `Asia/Dhaka`.
6. Document one day-of-week convention in the API contract. Do not mix JavaScript and database conventions.

## 6. Constraints and indexes

Prisma models include the principal primary keys, foreign keys, unique constraints and common query indexes. Add database-level constraints in SQL migrations where Prisma schema cannot express the rule:

- `CHECK (price >= 0)` for listing prices.
- `CHECK (total_price >= 0)` for booking totals.
- `CHECK (amount > 0)` for payments and refunds.
- `CHECK (rating BETWEEN 1 AND 5)` for reviews.
- `CHECK (start_at < end_at)` for bookings and blocked periods.
- `CHECK (day_of_week BETWEEN 0 AND 6)` or the team's chosen convention.
- A rule ensuring a listing has exactly the matching details table.
- A database-backed reservation overlap guard for inventory that is exclusive per listing.

### Suggested PostgreSQL overlap protection

For a listing that can only be reserved by one booking at a time, PostgreSQL can use an exclusion constraint. This requires the `btree_gist` extension. Confirm which statuses reserve inventory before applying the partial predicate.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings
ADD CONSTRAINT bookings_valid_period
CHECK (start_at < end_at);

-- Proposed status set only. Confirm the reservation/hold policy first.
ALTER TABLE bookings
ADD CONSTRAINT bookings_no_overlapping_active_periods
EXCLUDE USING gist (
  listing_id WITH =,
  tstzrange(start_at, end_at, '[)') WITH &&
)
WHERE (status IN ('PENDING_PROVIDER', 'AWAITING_PAYMENT', 'CONFIRMED'));
```

The `[)` range allows one booking to end exactly when the next begins. If a venue supports multiple simultaneous units/capacity rather than exclusive inventory, this constraint must be redesigned around the actual inventory model. Prisma does not represent this exclusion constraint directly; keep it in a reviewed SQL migration and test it with concurrent booking attempts.

## 7. Prisma schema

The accompanying `schema.prisma` is the proposed initial model definition. It includes:
- PostgreSQL datasource and Prisma Client generator
- enums for roles, listing, booking, inquiry, visit, payment and moderation states
- UUID primary keys
- explicit relation names where multiple relations connect the same models
- mapped snake_case database names
- `Decimal` money fields
- `Timestamptz(6)` event timestamps
- unique constraints and query indexes

The Prisma schema is a starting point, not a migration that has been run. Validate it against the installed Prisma version and repository conventions before generating migrations.

## 8. OPEN decisions — do not silently assume

| Decision | Status / required action |
|---|---|
| SSLCommerz final adoption | OPEN; architecture names it as initial candidate. Verify official API and account requirements |
| Supported Bangladesh payment methods (e.g. bKash/Nagad through gateway) | OPEN; verify gateway support and project approval |
| Payment timing: before provider approval, after approval, or authorization/hold | OPEN |
| Whether partial payments/deposits are allowed for short-term bookings | OPEN |
| Booking instant-eligibility criteria | OPEN |
| Which pending statuses block availability | OPEN; essential before overlap constraint is finalized |
| Booking request expiry duration and expiry job | OPEN |
| Cancellation window, fees and provider/customer cancellation rules | OPEN |
| Refund eligibility, amount, timing and gateway process | OPEN |
| Whether short-term listing inventory is exclusive or capacity-based | OPEN |
| Whether reviews are only for completed short-term bookings or also another verified experience | OPEN |
| Provider verification documents, retention and review workflow | OPEN |
| Whether inquiry messaging needs attachments or read receipts | OPEN |
| Push notification provider and device-token model | OPEN |
| Google Calendar integration workflow and data synchronization | OPEN |
| Search-history retention and privacy policy | OPEN |
| Exact Prisma version and repository package conventions | Inspect repository |
| Production backups, retention, monitoring and migration deployment process | OPEN |

## 9. Recommended implementation sequence

1. Inspect the existing repository, package versions, naming conventions and environment setup.
2. Agree on this logical model and resolve the OPEN booking/payment policies that affect constraints.
3. Add the Prisma schema to the backend package and configure `DATABASE_URL`.
4. Run Prisma formatting and validation using the installed package version.
5. Generate and review the initial migration; add SQL-only checks and exclusion constraints.
6. Seed only reference data such as amenities; do not seed fake production users or listings.
7. Implement user/Clerk mapping and provider authorization.
8. Implement listing CRUD and R2 media metadata.
9. Implement long-term inquiry and visit workflows.
10. Implement short-term availability and concurrency-safe booking.
11. Implement payment initiation, verification, idempotency and refund workflow after policy approval.
12. Add tests for authorization, invalid states, overlap races, duplicate payment events and failure paths.

## 10. Acceptance checklist

- [ ] Prisma schema validates with the repository's installed Prisma version.
- [ ] Migration creates all intended tables and relations.
- [ ] A user can have multiple roles without duplicate role rows.
- [ ] A provider can own multiple listings.
- [ ] Listing type and detail rows remain consistent.
- [ ] Long-term listings cannot enter the short-term booking/payment flow.
- [ ] Short-term bookings cannot overlap when the inventory policy says they reserve exclusive inventory.
- [ ] Booking price is calculated by the server.
- [ ] Duplicate gateway events cannot produce duplicate payment effects.
- [ ] Payment status changes only after backend verification.
- [ ] All event timestamps are stored consistently and displayed in Asia/Dhaka.
- [ ] Provider/customer/admin access is enforced on every protected resource.
- [ ] Destructive actions preserve required financial and audit history.

**Completion note:** This is a finalized logical specification based on the user's decisions, plus a proposed Prisma schema draft. No repository inspection, Prisma validation, migration generation or tests have been performed as part of preparing these design files.
