import { BookingStatus, type Prisma } from "@prisma/client";
import type { BookingResult } from "../bookings/bookings.service";

/**
 * What a section (experiences, or stays and venues) tells the payments module about its own bookings.
 * `claimBookings` locks what is being sold, and either says why the bookings cannot be given,
 * having changed no booking, or returns the step that confirms them.
 */
export type Claim = { problem: string } | { confirm: () => Promise<void> };
export type ClaimBookings = (
  tx: Prisma.TransactionClient,
  bookings: BookingResult[],
  now: Date,
) => Promise<Claim>;

/** EXPIRED still counts: a payment can arrive just after its hold ran out. */
export function statusProblem(status: BookingStatus): string | null {
  if (status === BookingStatus.AWAITING_PAYMENT || status === BookingStatus.EXPIRED) return null;
  if (status === BookingStatus.CONFIRMED || status === BookingStatus.COMPLETED)
    return "This booking was already paid for.";
  return "The booking was cancelled before the payment arrived.";
}
