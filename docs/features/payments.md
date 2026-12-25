# Test payments

Experiences, stays and venues are paid for through one module, `apps/api/src/modules/payments`, against the SSLCommerz sandbox. No real money moves. Long-term homes have no online payment.

## Who does what

| File | Job |
|---|---|
| `payments.gateway.ts` | Talks to SSLCommerz. Refuses the live address. |
| `payments.checkout.ts` | Opens the payment page. The amount is the price saved on the booking. |
| `payments.settlement.ts` | Money arrived: confirm every booking of the payment, or none and record a refund. |
| `payments.sections.ts` | What a section tells the module about its bookings. |
| `../experiences/experiences.payment.ts` | Seats: still free? confirm them. |
| `../bookings/bookings.payment.ts` | Stays and venues: dates still free and open? confirm them. |
| `payments.holds.ts` | How long an unpaid stay or venue is held. |
| `payments.cancellation-rule.ts` | The one refund rule. |
| `payments.admin.ts` | The admin's refunds list and "Mark as refunded". |

## Rules

- An accepted request is held for 24 hours, or until the start if sooner. An instant booking is held for 10 minutes. Experience seats are held for 10 minutes.
- A guest who cancels more than 24 hours before the start gets everything back; within the last 24 hours, 75%. A host who cancels returns everything.
- The same dates are never given twice: the database refuses overlapping unpaid, requested and confirmed bookings, and payments for one listing take turns.
- Refunds are sent by hand. An admin marks each one with a note.

## Settings (`apps/api/.env`)

`SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_BASE_URL` (blank = sandbox), `SSLCOMMERZ_ALLOW_LIVE` (false), `API_PUBLIC_URL`, `WEB_URL`. Without the store settings, nothing can be paid; `SIMULATED_PAYMENTS=true` gives a "confirm without paying" button for local work.

## Checking it

With a local Postgres: `scripts/verify-payments.mts` (experiences) and `scripts/verify-stay-payments.mts` (stays and venues). `scripts/fake-sslcommerz.mts` stands in for the sandbox.

## Not built

Host payouts for stays and venues (needs a business decision), commission on them, and sending refunds through SSLCommerz. A second charge on one payment page is only written to the log, not to the refunds list.
