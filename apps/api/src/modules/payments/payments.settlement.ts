import {
  CheckoutStatus,
  NotificationType,
  PaymentStatus,
  Prisma,
  type Checkout,
} from "@prisma/client";
import { prisma } from "../../core/db";
import { bookingInclude, emailLater, type BookingResult } from "../bookings/bookings.service";
import { claimStays } from "../bookings/bookings.payment";
import { claimSeats } from "../experiences/experiences.payment";
import { SEAT_TRANSACTION } from "../experiences/experiences.seats";
import { GATEWAY, type GatewayPayment } from "./payments.gateway";

export async function closeUnpaid(checkoutId: string, status: "FAILED" | "CANCELLED" | "EXPIRED") {
  const changed = await prisma.checkout.updateMany({
    where: { id: checkoutId, status: CheckoutStatus.PENDING },
    data: { status, checkedAt: new Date() },
  });
  if (changed.count)
    await prisma.payment.updateMany({
      where: { checkoutId, status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.FAILED },
    });
}

export const eventId = (validationId: string) => `${GATEWAY}:${validationId}`.slice(0, 191);

/** True when the gateway's payment is for this order, in its currency and for its exact amount. */
function matchesCheckout(payment: GatewayPayment, checkout: Checkout) {
  return (
    payment.transactionId === checkout.transactionId &&
    payment.currency === checkout.currency &&
    /^\d+(\.\d+)?$/.test(payment.amount) &&
    checkout.amount.equals(payment.amount)
  );
}

/** The money is in but the booking cannot be given: owe all of it back and tell the guest why. */
async function recordRefunds(
  tx: Prisma.TransactionClient,
  checkout: Checkout,
  problem: string,
  firstBookingId: string | undefined,
) {
  const payments = await tx.payment.findMany({
    where: { checkoutId: checkout.id },
    select: { id: true, amount: true },
  });
  await tx.refund.createMany({
    data: payments.map((row) => ({ paymentId: row.id, amount: row.amount, reason: problem })),
  });
  await tx.notification.create({
    data: {
      userId: checkout.customerId,
      title: "Payment to be refunded",
      message: `We received a test payment of ${checkout.currency} ${checkout.amount} but could not confirm your booking. ${problem} The full amount will be refunded.`,
      notificationType: NotificationType.BOOKING,
      relatedEntityType: "BOOKING",
      relatedEntityId: firstBookingId,
    },
  });
}

/** Money has arrived: give the guest every booking of the checkout, or none and record a full refund. */
export async function settle(checkoutId: string, payment: GatewayPayment, now = new Date()) {
  let confirmed: BookingResult[] = [];
  await prisma.$transaction(async (tx) => {
    // Notifications for the same payment take turns here, so only the first one acts.
    await tx.$queryRaw`SELECT id FROM checkouts WHERE id = ${checkoutId}::uuid FOR UPDATE`;
    const checkout = await tx.checkout.findUniqueOrThrow({
      where: { id: checkoutId },
      include: { payments: { select: { bookingId: true } } },
    });
    const event = (eventType: string) =>
      tx.paymentEvent.createMany({
        skipDuplicates: true,
        data: [
          {
            checkoutId,
            gatewayEventId: eventId(payment.validationId || payment.bankTransactionId),
            eventType,
            payload: payment,
            processedAt: now,
          },
        ],
      });
    if (checkout.paidAt) {
      if (payment.bankTransactionId === checkout.bankTransactionId) return;
      console.error(
        `[payments] Checkout ${checkoutId} was charged twice; the second charge needs a refund by hand.`,
      );
      await event("SECOND_CHARGE");
      return;
    }
    if (!matchesCheckout(payment, checkout)) {
      console.error(
        `[payments] Checkout ${checkoutId} got order ${payment.transactionId}, ${payment.currency} ${payment.amount} instead of order ${checkout.transactionId}, ${checkout.currency} ${checkout.amount}; nothing was confirmed.`,
      );
      await event("AMOUNT_MISMATCH");
      return;
    }
    await event("PAID");
    const bookings = await tx.booking.findMany({
      where: { id: { in: checkout.payments.flatMap((row) => row.bookingId ?? []) } },
      include: bookingInclude,
    });
    const problem = payment.highRisk
      ? "The bank marked this payment as high risk."
      : await giveBookings(tx, bookings, now);
    await tx.checkout.update({
      where: { id: checkoutId },
      data: {
        status: problem ? CheckoutStatus.REFUND_DUE : CheckoutStatus.PAID,
        paidAt: now,
        checkedAt: now,
        bankTransactionId: payment.bankTransactionId,
      },
    });
    await tx.payment.updateMany({
      where: { checkoutId },
      data: { status: problem ? PaymentStatus.REFUND_PENDING : PaymentStatus.SUCCESS, paidAt: now },
    });
    if (problem) await recordRefunds(tx, checkout, problem, bookings[0]?.id);
    else confirmed = bookings;
  }, SEAT_TRANSACTION);
  // Only once it is saved, so nobody is emailed about a payment that was rolled back.
  for (const booking of confirmed) emailLater("paid", booking);
}

/** Confirms every booking of one payment, or none. Returns why not. */
async function giveBookings(
  tx: Prisma.TransactionClient,
  bookings: BookingResult[],
  now: Date,
): Promise<string | null> {
  const sections = [
    { claim: claimSeats, own: bookings.filter((booking) => booking.sessionId) },
    { claim: claimStays, own: bookings.filter((booking) => !booking.sessionId) },
  ];
  // Every section is asked before any of them changes a booking.
  const confirmations: Array<() => Promise<void>> = [];
  for (const { claim, own } of sections) {
    if (!own.length) continue;
    const answer = await claim(tx, own, now);
    if ("problem" in answer) return answer.problem;
    confirmations.push(answer.confirm);
  }
  for (const confirm of confirmations) await confirm();
  return null;
}
