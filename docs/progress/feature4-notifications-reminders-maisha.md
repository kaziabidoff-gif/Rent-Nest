# Feature 4: Notifications, Calendar & Reminders

**Owner:** Maisha
**Branch:** `maisha/notifications-calendar-reminders`
**Unique third-party API:** Resend (email)
**Updated:** 2026-12-19

## 1. Overview

Feature 4 helps users remember visits, bookings and rent dates.

- **Notification bell** in the site header: shows unread alerts in a dropdown and marks them as read.
- **Reminders page** at `/dashboard/reminders`:
  - a month calendar of everything scheduled
  - upcoming visits, bookings and rent dates, read live from the user's account
  - the user's own reminders, with a form to create them and buttons to delete them or send a test email
- **Alerts when a reminder is due:** the API checks every minute, adds an in-app notification, and sends an email if the email alert is on.

The page works in English and Bangla, in light and dark themes, and on phones. All times are Bangladesh time (Asia/Dhaka).

### How a reminder works

1. The user saves a reminder. If the email alert is on, a confirmation email is sent straight away.
2. When the reminder is due, the API creates an in-app notification and sends the reminder email.
3. A failed reminder email is tried up to 3 times. Emails more than 24 hours late are skipped; the in-app alert is still created.

Several API servers can share one database: each reminder is claimed in the database first, so it is not sent twice.

## 2. Why Resend

- It sends transactional email through one simple API, has a free plan and an official `resend` npm package.
- `docs/architecture-context.md` already names Resend as the project's email service.
- The `onboarding@resend.dev` sender allows testing without owning a domain.

**No teammate API is reused.** Feature 4 does not use Gemini, Google Calendar, OpenStreetMap, Leaflet or Cohere. Before this feature, no code in the repository used Resend. The calendar is our own component.

## 3. Environment variables

Set these in `apps/api/.env` (never commit that file). Placeholders are in `apps/api/.env.example`.

| Variable | Required | Meaning |
|---|---|---|
| `RESEND_API_KEY` | For email only | Key from https://resend.com/api-keys. Without it the app still runs; only email is off. |
| `RESEND_FROM_EMAIL` | No | Sender address. Default: `onboarding@resend.dev`. |

**Test sender limit:** with `onboarding@resend.dev`, Resend only delivers to the email address that owns the Resend account. To receive test emails, sign in to Rent & Nest with that same address. To email other people, verify a domain in Resend and set `RESEND_FROM_EMAIL`.

## 4. Files

### Backend: created

Folder: `apps/api/src/feature4-notifications-reminders/`

| File | What it does |
|---|---|
| `feature4-notifications.routes.ts` | The six endpoints, sign-in checks and rate limits; starts the reminder check. |
| `feature4-notifications.service.ts` | Reminders, the account schedule, rent dates, and sending due reminders. |
| `feature4-notifications.validation.ts` | Checks dates, email format, reminder types and text lengths. |
| `feature4-notifications.resend.ts` | Resend client, email template and safe error messages. |
| `feature4-notifications.errors.ts` | Error type and JSON error responses. |
| `feature4-notifications.test.ts` | 18 tests: validation, email formatting, ownership, due reminders and HTTP. |

Database:

| File | What it does |
|---|---|
| `apps/api/prisma/schema/feature4-reminders.prisma` | The `Reminder` model and `ReminderType` enum. |
| `apps/api/prisma/migrations/20261219000000_feature4_reminders/migration.sql` | Creates the `reminders` table. It changes no existing table. |

### Backend: modified

| File | Change |
|---|---|
| `apps/api/src/app.ts` | 2 lines: import and mount the router at `/api`. |
| `apps/api/.env.example` | Resend placeholders. |
| `apps/api/package.json`, `pnpm-lock.yaml` | Adds the `resend` package. |

### Frontend: created

Folder: `apps/web/app/components/feature4-notifications-reminders/`

| File | What it does |
|---|---|
| `feature4-notifications-api.ts` | Calls the backend endpoints. |
| `feature4-notifications-types.ts` | TypeScript types. |
| `feature4-notifications-bell.tsx` | Header bell and dropdown. |
| `feature4-reminders-panel.tsx` | Reminders page: form, lists and messages. |
| `feature4-reminders-calendar.tsx` | Month calendar. |
| `feature4-reminders-dates.ts` | Bangladesh time conversion and suggested reminder times. |
| `feature4-reminders-dates.test.ts` | 3 tests for those dates. |
| `feature4-notifications-strings.ts` | English and Bangla text. |
| `feature4-notifications.css` | Styles, using the existing brand colours. |

Page: `apps/web/app/dashboard/reminders/page.tsx` shows the reminders panel.

### Frontend: modified

| File | Change |
|---|---|
| `apps/web/shared/shell/site-header.tsx` | The bell link is now the Feature 4 bell. |
| `apps/web/features/dashboard/components/customer-frame.tsx` | 1 line: Reminders link in the dashboard menu. |
| `apps/web/shared/i18n/en.ts`, `bn.ts` | 1 line each: the menu label. |

### Documentation

| File | Change |
|---|---|
| `docs/progress/feature4-notifications-reminders-maisha.md` | Created: this guide. |
| `docs/progress/maisha.md` | Updated: personal progress tracker. |

## 5. API endpoints

Every endpoint needs `Authorization: Bearer <Clerk session token>`. Users can only see and change their own records. Errors look like this:

```json
{ "success": false, "error": { "code": "REMINDER_NOT_FOUND", "message": "Reminder not found." } }
```

### GET /api/notifications

Newest 50 notifications.

```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": "3f0c…", "title": "Reminder: Pay rent", "message": "Bring the receipt",
        "notificationType": "REMINDER", "relatedEntityType": "REMINDER", "relatedEntityId": "9b1e…",
        "isRead": false, "createdAt": "2026-12-20T03:00:10.000Z"
      }
    ],
    "unread": 1
  }
}
```

### PATCH /api/notifications/:id/read

```json
{ "success": true, "data": { "id": "3f0c…", "isRead": true } }
```

### GET /api/reminders

`reminders` are the user's own, including the past 30 days. `upcoming` comes from their visits, bookings and active rental agreements.

```json
{
  "success": true,
  "data": {
    "reminders": [
      {
        "id": "9b1e…", "type": "RENT_DUE", "title": "Pay rent", "notes": null,
        "remindAt": "2027-01-04T03:00:00.000Z", "emailEnabled": true,
        "notifiedAt": null, "emailedAt": null, "createdAt": "2026-12-19T06:00:00.000Z"
      }
    ],
    "upcoming": [
      { "id": "77aa…", "type": "VISIT", "title": "Sunny flat in Mirpur", "at": "2026-12-22T04:00:00.000Z", "allDay": false, "status": "APPROVED", "viewer": "customer" }
    ],
    "email": { "address": "user@example.com", "configured": true }
  }
}
```

### POST /api/reminders

Request. `type` is `VISIT`, `BOOKING`, `RENT_DUE` or `CUSTOM`. `remindAt` needs a time zone and must be within one year. `notes` and `emailEnabled` are optional.

```json
{ "type": "RENT_DUE", "title": "Pay rent", "remindAt": "2027-01-04T09:00:00+06:00", "notes": "January", "emailEnabled": true }
```

Response `201`. `email.status` is `off`, `sent` or `failed`. The reminder is saved even if the email fails.

```json
{ "success": true, "data": { "reminder": { "id": "9b1e…", "title": "Pay rent", "…": "…" }, "email": { "status": "sent" } } }
```

Emails only go to the user's own account address. An optional `email` field is accepted only if it matches that address.

### DELETE /api/reminders/:id

```json
{ "success": true, "data": { "id": "9b1e…", "deleted": true } }
```

### POST /api/reminders/:id/send-email

Sends a test email now. No request body.

```json
{ "success": true, "data": { "reminderId": "9b1e…", "sent": true, "emailId": "49a3…" } }
```

### Error codes

| Status | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid input; `details` lists each field. |
| 401 | `UNAUTHENTICATED` | Not signed in. |
| 404 | `REMINDER_NOT_FOUND`, `NOTIFICATION_NOT_FOUND` | Missing, or belongs to someone else. |
| 409 | `REMINDER_LIMIT_REACHED` | 100 upcoming reminders already. |
| 429 | `RATE_LIMITED` | Over 20 new reminders or 5 test emails a minute. |
| 502 | `EMAIL_RECIPIENT_NOT_ALLOWED`, `EMAIL_SEND_FAILED` | Resend refused or could not send the email. |
| 503 | `EMAIL_NOT_CONFIGURED`, `EMAIL_KEY_INVALID`, `EMAIL_LIMIT_REACHED` | Key missing, rejected, or over its limit. |
| 503 | `REMINDERS_NOT_READY` | The migration has not been applied. |

## 6. How to test locally

1. From the repository root, install packages and update the Prisma client:
   ```
   pnpm install
   pnpm --filter @rent-nest/api prisma:generate
   ```
2. Make sure the `reminders` table exists. If `/dashboard/reminders` says the database update has not been applied, run the command below. It changes the database in `DIRECT_URL`, so agree with the team first if that database is shared.
   ```
   pnpm --filter @rent-nest/api prisma:migrate:deploy
   ```
3. Optional, for real emails: add `RESEND_API_KEY=re_...` to `apps/api/.env`.
4. Start each app in its own terminal:
   ```
   pnpm --filter @rent-nest/api dev
   pnpm --filter @rent-nest/web dev
   ```
5. Sign in at http://localhost:3000 and open **Dashboard > Reminders**.
6. Create a reminder for 2 minutes from now. With a key, switch on **Email alert**; a confirmation email should arrive.
7. Press **Send test email** on the reminder. Check the spam folder too.
8. Wait for the reminder time. Within about two minutes the bell shows a new alert. Open the bell and press **Mark as read**.
9. Delete the reminder.
10. Without a key, check that the page says email is not set up and reminders still save.

Automated tests:

```
cd apps/api
node --import tsx --test "src/feature4-notifications-reminders/*.test.ts"

cd ../web
node --import ../api/node_modules/tsx/dist/loader.mjs --test "app/components/feature4-notifications-reminders/*.test.ts"
```

`pnpm --filter @rent-nest/api test` includes the API tests. The web `test` script does not look inside `app/`, so the web tests need the command above.

## 7. Good to know

- Reminders are only sent while an API server is running.
- `reminders.user_id` has no foreign key, because adding one needs an edit to the shared `User` model. The app never hard-deletes users.
- The bell uses `POST /api/notifications/read-all`, added to this module when the old `/api/v1/notifications` router was retired, for **Mark all as read**.
- On phones the header bell is hidden, as before. Notifications are in the menu and Reminders is in the dashboard tabs.
