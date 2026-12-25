/**
 * The one cancellation rule, for experiences, stays and venues. Change it here, then change the wording guests
 * read before paying (`pay.rules` in the web strings).
 */
const HOUR_MS = 3_600_000;
export const FULL_REFUND_HOURS = 24;
const LATE_REFUND_SHARE = 0.75;

/** The part of the payment a guest gets back when they cancel: all of it, or 75% in the last 24 hours. */
export function guestRefundShare(startAt: Date, now: Date) {
  return startAt.getTime() - now.getTime() > FULL_REFUND_HOURS * HOUR_MS ? 1 : LATE_REFUND_SHARE;
}

/** A host who cancels always returns everything. */
export const HOST_CANCEL_REFUND_SHARE = 1;
