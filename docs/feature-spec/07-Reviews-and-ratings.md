# 07 — Reviews and Ratings

**Status:** Implementation in progress  
**Eligibility:** One review per completed short-term booking  
**Moderation:** Publish when AI returns a clean result; flagged or unavailable/failed audits require manual administrator review

## Customer flow and rules

- A customer can review only a completed short-term booking that belongs to their own authenticated application user.
- Each booking can have at most one review, enforced by the unique booking relationship.
- Rating is an integer from 1 to 5. Written feedback is required and must contain 20–2000 trimmed characters.
- Customers can view, edit and soft-delete their own reviews. An edit is validated and audited again. Reviews already waiting for manual moderation remain hidden after an edit until an administrator decides.
- Public property ratings include only published, visible, non-deleted reviews. Average, count and 1–5 distribution are calculated from PostgreSQL on each read; they are not separately cached.
- Customers may report another customer's published review once. Reports are available to administrators.
- Reviewers are displayed by first name and last initial. Public review text never exposes account email or phone.

## AI audit and administrator decision

- The API sends review text to the server-side Gemini Content Audit using the shared `geminiModel()` and `readGeminiApiKey()` helpers. Failed or unavailable audits are recorded and held for administrator review; they are never treated as successful moderation.
- An AI flag or failed/unavailable audit hides the review and puts it in `PENDING_REVIEW`; it does not reject or delete it. An administrator must decide whether to publish a held review.
- An administrator can approve or reject flagged or reported reviews. The decision is persisted on the review and notification records inform the author. Open reports are resolved with the decision.
- AI audit results and admin decisions are stored separately. An AI result cannot write the administrator decision fields.

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/listings/:listingId/reviews?limit=&cursor=&sort=` | Public rating summary and paginated reviews (`newest`, `oldest`, `highest`, or `lowest`; defaults to `newest`) |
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
