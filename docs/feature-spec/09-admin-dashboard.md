# Feature 09 — Admin Dashboard

**Branch:** `feature/admin-dashboard` (from `integration/all-features`)
**Status:** In progress
**Owner:** Kazi Abiduzzaman (admin workflows are a shared team responsibility)

## 1. Goal
Give administrators one place to moderate listings, verify providers, manage users and roles, and message users. Admins use their normal Rent & Nest account; admin power comes only from the `ADMIN` role in PostgreSQL.

## 2. Decisions (approved 2026-12-13)
- **Same sign-in.** No separate admin login. Clerk proves identity; Express checks the `ADMIN` role in `user_roles` on every admin request.
- **Admin mode toggle.** Admins see an "Admin mode" switch in the web header. On → `/admin`; off → back to the public site. Non-admins never see it. The switch is navigation only; it grants nothing.
- **Bootstrap admin.** The first admin is granted with a one-off script, `pnpm --filter @rent-nest/api admin:grant <email>`. No email is hardcoded and no env list grants admin. After that, admins grant or remove roles from the dashboard.
- **Web only** for this version. Mobile can reuse the same API later.
- **Theme.** The same brand palette. Admin mode is marked by a Charcoal (`#252A27`) admin bar and Warm Sand (`#D9A66F`) accents (active nav, focus rings, key figures). No new colours.
- **No schema change.** Uses existing `UserRoleAssignment`, `ProviderProfile`, `ModerationRecord` and `Notification` tables.

## 3. Authorization rules (API-enforced)
- Every `/api/v1/admin/*` route requires a Clerk session **and** an active user holding `ADMIN`. Otherwise `401 UNAUTHENTICATED` or `403 ADMIN_REQUIRED`.
- An admin cannot deactivate themself or remove their own `ADMIN` role.
- The last remaining active admin cannot lose `ADMIN`.
- `CUSTOMER` is always kept; it is the base role.
- Verifying a provider also grants `PROVIDER`; rejecting does not remove existing listings.
- Every listing decision writes a `ModerationRecord` (admin, decision, reason, time) in the same transaction as the status change.
- Affected users get a `SYSTEM` or `LISTING` notification for listing decisions, provider decisions, role changes and account (de)activation.

## 4. API (`/api/v1/admin`)
| Method | Path | Purpose |
|---|---|---|
| GET | `/overview` | Counts (users, admins, inactive, pending providers, listings by status) and recent decisions |
| GET | `/users?q&role&status&page&limit` | Search users (name/email), filter by role and active/inactive |
| GET | `/users/:id` | Full details: profile, roles, provider profile, listings, saved count, recent notifications, decisions made |
| PATCH | `/users/:id` | Edit `firstName`, `lastName`, `phone`, `isActive` |
| PUT | `/users/:id/roles` | Replace roles (`CUSTOMER` kept automatically) |
| GET | `/providers?status&page&limit` | Provider profiles, default `PENDING` |
| PATCH | `/providers/:id` | `{ status: VERIFIED \| REJECTED \| PENDING, notes? }` (notes required for `REJECTED`) |
| GET | `/listings?status&type&q&page&limit` | All listings, any status |
| GET | `/listings/:id` | Full listing (exact coordinates, signed media) plus moderation history |
| POST | `/listings/:id/decision` | `{ decision: APPROVED \| REJECTED \| FLAGGED, reason? }` |
| POST | `/notifications` | `{ title, message, userIds? , audience? }`, audience `ALL \| CUSTOMERS \| PROVIDERS \| ADMINS` |
| GET | `/moderation?page&limit` | Decision history |

Listing decisions: `APPROVED` → `PUBLISHED` (sets `publishedAt` if empty, clears `archivedAt`); `REJECTED` → `REJECTED`; `FLAGGED` → `PENDING_REVIEW` (hidden from public until re-reviewed). `REJECTED` and `FLAGGED` need a reason.

## 5. User notifications (`/api/notifications`, owned by Feature 4)
| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Caller's latest 50 notifications and unread count |
| PATCH | `/:id/read` | Mark one as read (own only) |
| POST | `/read-all` | Mark all as read |

The web header shows a Notifications link with the unread count; `/notifications` lists them.

## 6. Web screens
- `/admin`: Overview cards and recent decisions.
- `/admin/listings`, `/admin/listings/[id]`: queue (default pending review), detail with gallery, facts and a decision form.
- `/admin/providers`: verification queue with verify/reject (with notes).
- `/admin/users`, `/admin/users/[id]`: search, details, profile edit, roles, activate/deactivate, send a message.
- `/admin/notifications`: compose to one user, several users or an audience.
- `/admin/activity`: moderation history.
- Every screen has loading, empty, error and success states; destructive actions (reject, deactivate, remove admin) ask for confirmation.

## 7. Out of scope / follow-ups
- Editing listing content as an admin (status decisions only).
- Email delivery of notifications (Resend) and mobile push.
- A general audit table for non-listing admin actions (needs a team-agreed migration); for now these are recorded as notifications to the affected user and server logs.
- Banning in Clerk; deactivation blocks the app API only.
- Two-step verification for admin sessions.
- Mobile admin mode.
