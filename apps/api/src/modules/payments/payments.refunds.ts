import { PaymentStatus, Prisma, RefundStatus } from "@prisma/client";

/**
 * Refunds are recorded here as PENDING. An admin sends the money by hand and marks each one, in `payments.admin.ts`.
 */

/** Records what goes back to the guest for one booking. Returns null when nothing was paid. */
export async function refundBooking(
  tx: Prisma.TransactionClient,
  bookingId: string,
  share: number,
  reason: string,
): Promise<Prisma.Decimal | null> {
  if (share <= 0) return null;
  const paid = await tx.payment.findMany({
    where: { bookingId, status: PaymentStatus.SUCCESS },
    select: { id: true, amount: true },
  });
  let total: Prisma.Decimal | null = null;
  for (const payment of paid) {
    const amount = payment.amount.mul(share).toDecimalPlaces(2);
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.REFUND_PENDING },
    });
    await tx.refund.create({ data: { paymentId: payment.id, amount, reason } });
    total = amount.add(total ?? 0);
  }
  return total;
}

type PaidRow = {
  amount: Prisma.Decimal;
  refunds: Array<{ amount: Prisma.Decimal; status: RefundStatus }>;
};
/** What the guest paid for a booking and what is going back. */
export function paymentSummary(payments: PaidRow[]) {
  if (!payments.length) return null;
  const sum = (values: Prisma.Decimal[]) =>
    values.reduce((total, value) => total.add(value), new Prisma.Decimal(0));
  const refunds = payments
    .flatMap((payment) => payment.refunds)
    .filter((refund) => refund.status !== RefundStatus.FAILED);
  return {
    paid: sum(payments.map((payment) => payment.amount)).toString(),
    refund: refunds.length ? sum(refunds.map((refund) => refund.amount)).toString() : null,
    refundSent:
      refunds.length > 0 && refunds.every((refund) => refund.status === RefundStatus.SUCCESS),
  };
}
