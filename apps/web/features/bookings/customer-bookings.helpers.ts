import { formatNumber, localeFor, type DictKey, type Lang } from "@/shared/i18n";
import type { CustomerBooking, CustomerVisit } from "./customer-bookings.types";

export type StatusTone = "good" | "warn" | "bad" | "neutral";
export type BookingPriceUnit = "NIGHT" | "DAY" | "HOUR" | "SESSION" | "PERSON" | "TOTAL";

const ACTIVE_BOOKING_STATUSES = new Set(["PENDING_PROVIDER", "AWAITING_PAYMENT", "CONFIRMED"]);
const BOOKING_RANK: Record<string, number> = {
  AWAITING_PAYMENT: 0,
  CONFIRMED: 1,
  PENDING_PROVIDER: 2,
  COMPLETED: 3,
  CANCELLED: 4,
  REJECTED: 5,
  EXPIRED: 6,
};

const VISIT_RANK: Record<string, number> = {
  RESCHEDULE_PROPOSED: 0,
  APPROVED: 1,
  RESCHEDULE_REQUESTED: 2,
  CANCELLATION_REQUESTED: 3,
  REQUESTED: 4,
  COMPLETED: 5,
  CANCELLED: 6,
  REJECTED: 7,
};

export function bookingStatusKey(status: string): DictKey | null {
  switch (status) {
    case "PENDING_PROVIDER":
      return "bookings.status.PENDING_PROVIDER";
    case "AWAITING_PAYMENT":
      return "bookings.status.AWAITING_PAYMENT";
    case "CONFIRMED":
      return "bookings.status.CONFIRMED";
    case "COMPLETED":
      return "bookings.status.COMPLETED";
    case "CANCELLED":
      return "bookings.status.CANCELLED";
    case "REJECTED":
      return "bookings.status.REJECTED";
    case "EXPIRED":
      return "bookings.status.EXPIRED";
    default:
      return null;
  }
}

export function bookingStatusTone(status: string): StatusTone {
  if (status === "CONFIRMED" || status === "COMPLETED") return "good";
  if (status === "PENDING_PROVIDER" || status === "AWAITING_PAYMENT") return "warn";
  if (status === "CANCELLED" || status === "REJECTED" || status === "EXPIRED") return "bad";
  return "neutral";
}

export function visitStatusKey(status: string): DictKey | null {
  switch (status) {
    case "REQUESTED":
      return "visits.status.REQUESTED";
    case "APPROVED":
      return "visits.status.APPROVED";
    case "RESCHEDULE_REQUESTED":
      return "visits.status.RESCHEDULE_REQUESTED";
    case "RESCHEDULE_PROPOSED":
      return "visits.status.RESCHEDULE_PROPOSED";
    case "CANCELLATION_REQUESTED":
      return "visits.status.CANCELLATION_REQUESTED";
    case "CANCELLED":
      return "visits.status.CANCELLED";
    case "REJECTED":
      return "visits.status.REJECTED";
    case "COMPLETED":
      return "visits.status.COMPLETED";
    default:
      return null;
  }
}

export function visitStatusTone(status: string): StatusTone {
  if (status === "APPROVED" || status === "COMPLETED") return "good";
  if (
    status === "REQUESTED" ||
    status === "RESCHEDULE_REQUESTED" ||
    status === "RESCHEDULE_PROPOSED" ||
    status === "CANCELLATION_REQUESTED"
  )
    return "warn";
  if (status === "CANCELLED" || status === "REJECTED") return "bad";
  return "neutral";
}

export function formatMoney(lang: Lang, amount: string | number): string {
  const numeric = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return `৳${amount}`;
  return `৳${formatNumber(lang, numeric)}`;
}

/** Shows the listing's base price + unit when available, otherwise falls back to the booking total. */
export function bookingDisplayPrice(
  booking: Pick<CustomerBooking, "totalPrice" | "listing">,
  lang: Lang,
): { amount: string; unit: BookingPriceUnit } {
  const hasBase =
    booking.listing.price !== undefined && Number.isFinite(Number(booking.listing.price));
  if (hasBase && booking.listing.listingType === "EXPERIENCE") {
    return { amount: formatMoney(lang, booking.listing.price!), unit: "PERSON" };
  }
  const details = booking.listing.shortTermDetails;
  if (hasBase && details) {
    if (details.durationUnit === "NIGHT")
      return { amount: formatMoney(lang, booking.listing.price!), unit: "NIGHT" };
    return {
      amount: formatMoney(lang, booking.listing.price!),
      unit: details.pricingUnit,
    };
  }
  return { amount: formatMoney(lang, booking.totalPrice), unit: "TOTAL" };
}

function dhakaDateKey(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function formatDhakaDateTime(lang: Lang, value: string): string {
  const date = new Date(value);
  return new Intl.DateTimeFormat(localeFor(lang), {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatBookingRange(lang: Lang, startAt: string, endAt: string): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const locale = localeFor(lang);
  const zone = { timeZone: "Asia/Dhaka" } as const;
  if (dhakaDateKey(startAt) === dhakaDateKey(endAt)) {
    const day = new Intl.DateTimeFormat(locale, {
      ...zone,
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(start);
    const time = new Intl.DateTimeFormat(locale, {
      ...zone,
      hour: "numeric",
      minute: "2-digit",
    });
    return `${day} · ${time.format(start)} – ${time.format(end)}`;
  }
  const day = new Intl.DateTimeFormat(locale, {
    ...zone,
    day: "numeric",
    month: "short",
  });
  const year = new Intl.DateTimeFormat(locale, { ...zone, year: "numeric" }).format(end);
  return `${day.format(start)} – ${day.format(end)}, ${year}`;
}

export function formatLocationLine(place: { area: string | null; city: string }): string {
  return place.area ? `${place.area}, ${place.city}` : place.city;
}

/** Matches `bookings.service.ts` cancellation guards so the UI only offers valid actions. */
export function canCustomerCancelBooking(booking: CustomerBooking, nowMs: number): boolean {
  if (!ACTIVE_BOOKING_STATUSES.has(booking.status)) return false;
  if (booking.checkedInAt) return false;
  if (new Date(booking.startAt).getTime() <= nowMs) return false;
  if (
    booking.status !== "CONFIRMED" &&
    booking.expiresAt !== null &&
    new Date(booking.expiresAt).getTime() <= nowMs
  )
    return false;
  return true;
}

/** Matches `visits.service.ts` cancellation-request guards. */
export function canCustomerRequestVisitCancel(visit: CustomerVisit, nowMs: number): boolean {
  return (
    (visit.status === "APPROVED" || visit.status === "REQUESTED") &&
    new Date(visit.scheduledAt).getTime() > nowMs
  );
}

export function canCustomerRequestReschedule(visit: CustomerVisit, nowMs: number): boolean {
  return visit.status === "APPROVED" && new Date(visit.scheduledAt).getTime() > nowMs;
}

/** Returns the newest message attached to the visit's current proposal or latest host update. */
export function latestVisitMessage(visit: CustomerVisit): string | null {
  for (let i = visit.events.length - 1; i >= 0; i -= 1) {
    const event = visit.events[i];
    if (event.toStatus === visit.status && event.message?.trim()) return event.message.trim();
  }
  return null;
}

/** Converts a `datetime-local` value interpreted in Asia/Dhaka (UTC+6) into an ISO timestamp. */
export function toIsoDhaka(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return "";
  const [y, m, d, h, mi] = match.slice(1).map(Number);
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate() || h > 23 || mi > 59)
    return "";
  return new Date(Date.UTC(y, m - 1, d, h - 6, mi)).toISOString();
}

export function dhakaInputMin(nowMs: number): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(nowMs))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function sortBookings(items: CustomerBooking[]): CustomerBooking[] {
  return [...items].sort((a, b) => {
    const rankDiff = (BOOKING_RANK[a.status] ?? 9) - (BOOKING_RANK[b.status] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    return new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
  });
}

export function sortVisits(items: CustomerVisit[]): CustomerVisit[] {
  return [...items].sort((a, b) => {
    const rankDiff = (VISIT_RANK[a.status] ?? 9) - (VISIT_RANK[b.status] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
  });
}
