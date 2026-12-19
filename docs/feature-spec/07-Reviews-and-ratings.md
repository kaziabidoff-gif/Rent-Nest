# 07 — Reviews and Ratings

**Status:** Implementation in progress  
**Eligibility:** One review per completed short-term booking  
**Moderation:** Publish immediately unless AI flags content for manual administrator review

## Customer flow and rules

- A customer can review only a completed short-term booking that belongs to their own authenticated application user.
- Each booking can have at most one review, enforced by the unique booking relationship.
- Rating is an integer from 1 to 5. Written feedback is required and must contain 20–2000 trimmed characters.
- Customers can view, edit and soft-delete their own reviews. An edit is validated and audited again. Reviews already waiting for manual moderation remain hidden after an edit until an administrator decides.
- Public property ratings include only published, visible, non-deleted reviews. Average, count and 1–5 distribution are calculated from PostgreSQL on each read; they are not separately cached.
- Customers may report another customer's published review once. Reports are available to administrators.
- Reviewers are displayed by first name and last initial. Public review text never exposes account email or phone.

## AI audit and administrator decision

- The API sends review text to the server-side Gemini Content Audit when `GEMINI_API_KEY` is configured (`GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`). Failed or unavailable audits are recorded for administrator review while preserving the documented fail-open publication policy.
- An AI flag hides the review and puts it in `PENDING_REVIEW`; it does not reject or delete it. API failure is logged and the review publishes under the selected publish-immediately policy.
- An administrator can approve or reject flagged or reported reviews. The decision is persisted on the review and notification records inform the author. Open reports are resolved with the decision.
- AI audit results and admin decisions are stored separately. An AI result cannot write the administrator decision fields.

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/listings/:listingId/reviews?limit=&cursor=` | Public rating summary and paginated reviews |
| GET | `/api/v1/reviews/eligibility?listingId=` | Return the authenticated customer's eligible unreviewed completed bookings |
| POST | `/api/v1/reviews` | Submit review using `{ bookingId, rating, comment }` |
| GET | `/api/v1/reviews/mine` | List the authenticated customer's own reviews |
| PATCH | `/api/v1/reviews/:id` | Edit an owned review |
| DELETE | `/api/v1/reviews/:id` | Soft-delete an owned review |
| POST | `/api/v1/reviews/:id/reports` | Report a public review |
| GET | `/api/v1/reviews/moderation` | Administrator moderation and report queue |
| PATCH | `/api/v1/reviews/:id/moderation` | Administrator decision `{ decision: "APPROVE" | "REJECT", reason? }` |

## Database changes

The existing `reviews` model is extended with moderation status, AI flag reason, administrator decision metadata and soft deletion. `review_reports` stores unique per-customer reports. The migration adds a database rating check, foreign keys and indexes. No denormalized rating columns are introduced.

## Verification remaining

Domain validation and rating calculation tests run without a database. Apply the migration only to a non-production PostgreSQL environment before testing booking ownership, duplicate submissions, edit/delete authorization, moderation notifications and report workflow end to end. Gemini flag behavior requires a configured test key; test it without logging the key or review payload.
