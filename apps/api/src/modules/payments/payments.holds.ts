/** How long an unpaid booking of a stay or venue keeps its dates. Experience seats have their own ten minutes. */
export const INSTANT_HOLD_MINUTES = 10;
export const ACCEPTED_HOLD_MINUTES = 24 * 60;

const MINUTE_MS = 60_000;
/** A hold never lasts past the start of what it is holding. */
export function paymentDeadline(now: Date, startAt: Date, minutes: number) {
  return new Date(Math.min(now.getTime() + minutes * MINUTE_MS, startAt.getTime()));
}
