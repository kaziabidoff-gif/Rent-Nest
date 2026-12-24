# Release: Experiences

Adds experience listings, shared sessions with a 10-minute seat hold, SSLCommerz **test** payments, ticket check-in, host earnings and corrected prices for stays. No real money moves. Long-term homes never take payments.

## Before you merge

- Merging may deploy by itself. If Vercel or Railway deploys automatically from `main`, turn that off first, or do steps 1 and 2 below before merging. The new API needs the new tables.
- The real SSLCommerz sandbox has not been tested yet. Payments were tested only against `apps/api/scripts/fake-sslcommerz.mts`.

## The six new migrations

All are in `apps/api/prisma/migrations` and run in this order.

| Migration | What it does |
|---|---|
| `20261222000000_booking_price_lines` | New table `booking_lines`: the price breakdown a booking was agreed at. Older bookings keep their total and have no lines. |
| `20261222010000_experience_listing_type` | Adds `EXPERIENCE` to the listing types. This cannot be undone. |
| `20261222020000_experience_details` | New table `experience_details`. |
| `20261222030000_experience_sessions` | New table `experience_sessions` and column `bookings.session_id`. Replaces the no-overlap rule on bookings: it now also covers bookings waiting for payment, and no longer covers seat bookings. |
| `20261222040000_checkouts` | New table `checkouts`; links payments and payment events to it. |
| `20261222050000_tickets_and_payouts` | New table `payouts`; adds ticket code, check-in time, commission rate and payout to bookings. |

None of them deletes rows or columns.

## Settings

Set these in the host's environment settings, never in the repository.

### API

| Name | Value |
|---|---|
| `SSLCOMMERZ_STORE_ID` | Your sandbox store ID. |
| `SSLCOMMERZ_STORE_PASSWORD` | Your sandbox store password. |
| `SSLCOMMERZ_BASE_URL` | Leave blank (the sandbox). The live gateway is refused. |
| `API_PUBLIC_URL` | The public `https` address of the API. SSLCommerz sends guests and notices here. |
| `WEB_URL` | The public address of the website. Guests return here after paying. |
| `SIMULATED_PAYMENTS` | Leave unset. `true` confirms seats without any payment. |

Already in use and still required: `DATABASE_URL`, `DIRECT_URL` (migrations), `CORS_ORIGINS`, the Clerk keys, and `TRUST_PROXY=1` behind one reverse proxy.

Without the two store settings, the API starts normally and starting a payment returns "payments are not configured".

### Website

No new settings. `NEXT_PUBLIC_API_URL` and the Clerk settings stay as they are.

### Local use

Put the API settings in `apps/api/.env`. The fake gateway (`SSLCOMMERZ_BASE_URL=http://localhost:4100`) works only when `NODE_ENV` is not `production`, so it is refused inside the Docker container.

## Going live

Keep this order.

### 1. Back up the database

Either create a Neon branch from the live branch, or run this with the direct (not pooled) connection:

```bash
pg_dump --format=custom --file=before-experiences.dump "$DIRECT_URL"
```

Note the time. Check that the file or branch exists before going on.

### 2. Migrate

First look for bookings that would block the new no-overlap rule. This only reads:

```sql
SELECT a.booking_reference AS first, b.booking_reference AS second
FROM bookings a
JOIN bookings b
  ON a.listing_id = b.listing_id
 AND a.id < b.id
 AND tstzrange(a.start_at, a.end_at, '[)') && tstzrange(b.start_at, b.end_at, '[)')
WHERE a.status IN ('PENDING_PROVIDER', 'AWAITING_PAYMENT', 'CONFIRMED')
  AND b.status IN ('PENDING_PROVIDER', 'AWAITING_PAYMENT', 'CONFIRMED');
```

It should return no rows. If it returns some, cancel one booking of each pair in the app first.

Then, from the merged `main`, with `DIRECT_URL` pointing at the live database:

```bash
pnpm install --frozen-lockfile
pnpm --filter @rent-nest/api prisma:migrate:deploy
pnpm --filter @rent-nest/api exec prisma migrate status
```

The last command should say the schema is up to date. The old API keeps working on the new schema as long as no experience listing exists.

**If a migration stops with an error,** do not deploy the API. When `20261222030000_experience_sessions` was made to fail on a local database, none of its changes remained and the three earlier ones stayed applied. After fixing the cause:

```bash
pnpm --filter @rent-nest/api exec prisma migrate resolve --rolled-back 20261222030000_experience_sessions
pnpm --filter @rent-nest/api prisma:migrate:deploy
```

### 3. Deploy the API

Add the API settings, then deploy. Check:

- `GET /health/ready` says the database is connected.
- `GET /api/v1/payments/options` returns `"gateway": true` and `"simulated": false`.

### 4. Deploy the website

Then check, on a phone and a computer:

1. A home and a stay still open, and stays show the right price.
2. As a host, publish one experience with a session.
3. As a guest, hold a seat. The exact meeting point must not be visible yet.
4. Pay with a test card from SSLCommerz's sandbox page. Then repeat and choose fail, and again and choose cancel.
5. After a successful payment, the ticket and the meeting point appear.
6. The host checks the guest in, and earnings show the booking.
7. Every payment screen says it is a test payment.

## How to go back

Once any experience listing exists, **the previous API cannot simply be redeployed**. It does not know the `EXPERIENCE` type: its admin listing queue fails, and public search fails while an experience is published. Archiving the experiences repairs public search but not the admin queue.

### Preferred: keep the new code and switch payments off

1. Archive the experience listings.
2. Remove `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD`, keep `SIMULATED_PAYMENTS` unset, and restart the API.

Nobody can start a payment, and no data is lost. Payments still open when you do this are not checked until the settings return.

### If no experience listing was ever created

Redeploy the previous website, then the previous API. Leave the database as it is.

### Last resort: restore the backup

Stop the API, restore the backup from step 1, then redeploy the previous API and website. **Everything written since the backup is lost**, including new users, listings and bookings.

Do not roll back only the website while experiences are published: the old website would show them as homes priced per month.
