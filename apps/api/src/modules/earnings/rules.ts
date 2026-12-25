import { BookingStatus, PaymentStatus, Prisma, RefundStatus } from "@prisma/client";

export type EarningState =
  "UPCOMING" | "NOT_CHECKED_IN" | "CHECKED_IN" | "READY" | "PAID_OUT" | "REFUNDED";
export type EarningBooking = {
  status: BookingStatus;
  endAt: Date;
  checkedInAt: Date | null;
  payoutId: string | null;
  commissionRate: Prisma.Decimal | null;
  payments: Array<{
    status: PaymentStatus;
    amount: Prisma.Decimal;
    refunds: Array<{ amount: Prisma.Decimal; status: RefundStatus }>;
  }>;
};

/** Splits what the guest paid, less what goes back to them, between host and platform. The two shares always add up to what was kept. */
export function earningOf(booking: EarningBooking, now: Date) {
  const sum = (values: Prisma.Decimal[]) =>
    values.reduce((total, value) => total.add(value), new Prisma.Decimal(0));
  // A second payment for the same booking is refunded in full, so it nets to nothing here.
  const paid = sum(booking.payments.map((payment) => payment.amount));
  const refunded = sum(
    booking.payments
      .flatMap((payment) => payment.refunds)
      .filter((refund) => refund.status !== RefundStatus.FAILED)
      .map((refund) => refund.amount),
  );
  const kept = paid.sub(refunded);
  const commission = kept
    .mul(booking.commissionRate ?? 0)
    .div(100)
    .toDecimalPlaces(2);
  return {
    paid,
    refunded,
    commission,
    hostShare: kept.sub(commission),
    state: stateOf(booking, kept, now),
  };
}

function stateOf(booking: EarningBooking, kept: Prisma.Decimal, now: Date): EarningState {
  if (booking.payoutId) return "PAID_OUT";
  if (kept.lte(0)) return "REFUNDED";
  // What a late cancellation leaves behind has nothing more to wait for.
  if (booking.status === BookingStatus.COMPLETED || booking.status === BookingStatus.CANCELLED)
    return "READY";
  if (booking.checkedInAt) return "CHECKED_IN";
  return booking.endAt > now ? "UPCOMING" : "NOT_CHECKED_IN";
}
