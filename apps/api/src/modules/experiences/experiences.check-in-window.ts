/** An experience's doors open this long before the start. */
const EARLY_MS = 60 * 60_000;

type Period = { sessionId: string | null; startAt: Date; endAt: Date };

/**
 * Whether a guest may be checked in right now. A stay or venue opens at its start time, not before:
 * a checked-in booking can no longer be cancelled, so an early door would take away a refund.
 */
export function isDoorOpen(booking: Period, now: Date) {
  const early = booking.sessionId ? EARLY_MS : 0;
  return now.getTime() >= booking.startAt.getTime() - early && now <= booking.endAt;
}
