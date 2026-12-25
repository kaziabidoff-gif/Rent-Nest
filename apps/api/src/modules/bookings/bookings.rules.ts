import type { DurationUnit } from "@prisma/client";
import { localDateDifference } from "../availability/availability.time-rules";

export class BookingRuleError extends Error {}

export function calculateDurationUnits(startAt: Date, endAt: Date, durationUnit: DurationUnit) {
  if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime()) || startAt >= endAt)
    throw new BookingRuleError("Check-out must be after check-in.");
  if (durationUnit === "HOUR") return (endAt.getTime() - startAt.getTime()) / 3_600_000;
  const days = localDateDifference(startAt, endAt);
  if (days < 1) throw new BookingRuleError("Choose at least one calendar day or night.");
  return days;
}

export function isOverlapping(startA: Date, endA: Date, startB: Date, endB: Date) {
  return startA < endB && endA > startB;
}

export function canTransitionBooking(from: string, to: string) {
  const transitions: Record<string, readonly string[]> = {
    PENDING_PROVIDER: ["AWAITING_PAYMENT", "REJECTED", "CANCELLED", "EXPIRED"],
    AWAITING_PAYMENT: ["CONFIRMED", "CANCELLED", "EXPIRED"],
    CONFIRMED: ["CANCELLED", "COMPLETED"],
  };
  return transitions[from]?.includes(to) ?? false;
}
