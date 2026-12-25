/** What the Today screen says about dates and counts. No network and no React, so it can be tested. */
import type { HostSession } from "../experiences/experiences.api";

const DHAKA_OFFSET_MS = 6 * 3_600_000;
const DAY_MS = 86_400_000;
const EVENING_HOUR = 17;

const dhakaDayNumber = (date: Date) => Math.floor((date.getTime() + DHAKA_OFFSET_MS) / DAY_MS);
const dhakaHour = (date: Date) => new Date(date.getTime() + DHAKA_OFFSET_MS).getUTCHours();

export type SessionDay = "tonight" | "today" | "tomorrow" | "later";

export function sessionDay(startAt: string, now = new Date()): SessionDay {
  const start = new Date(startAt);
  const days = dhakaDayNumber(start) - dhakaDayNumber(now);
  if (days <= 0) return dhakaHour(start) >= EVENING_HOUR ? "tonight" : "today";
  return days === 1 ? "tomorrow" : "later";
}

/** The soonest session that still has paying guests. The list arrives ordered by start time. */
export function nextSession(sessions: HostSession[]): HostSession | null {
  return sessions.find((session) => !session.cancelled && session.confirmedSeats > 0) ?? null;
}

export function seatCounts(session: HostSession) {
  const arrived = session.guests
    .filter((guest) => guest.checkedInAt)
    .reduce((sum, guest) => sum + guest.guestCount, 0);
  const open = Math.max(0, session.capacity - session.confirmedSeats - session.heldSeats);
  return { arrived, total: session.confirmedSeats, open };
}

/** Whole nights between two moments, by the Bangladesh calendar. Zero means the same day. */
export function nightsBetween(startAt: string, endAt: string) {
  return dhakaDayNumber(new Date(endAt)) - dhakaDayNumber(new Date(startAt));
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
