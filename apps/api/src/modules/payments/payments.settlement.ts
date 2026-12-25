import {
  BookingStatus,
  CheckoutStatus,
  NotificationType,
  PaymentStatus,
  Prisma,
  type Checkout,
} from "@prisma/client";
import { prisma } from "../../core/db";
import { bookingInclude, type BookingResult } from "../bookings/bookings.service";
import {
  expireSessionHolds,
  lockSession,
  SEAT_TRANSACTION,
  takeSeats,
} from "../experiences/experiences.seats";
import { announceConfirmed } from "../experiences/experiences.session-service";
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

/** The money is in but the seats cannot be given: owe all of it back and tell the guest why. */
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
      orderBy: { sessionId: "asc" },
    });
    const problem = payment.highRisk
      ? "The bank marked this payment as high risk."
      : await giveSeats(tx, bookings, now);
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
  }, SEAT_TRANSACTION);
}

/** Confirms all bookings, taking seats again where a hold ran out. Returns why not when any of them is impossible, having changed nothing. */
async function giveSeats(
  tx: Prisma.TransactionClient,
  bookings: BookingResult[],
  now: Date,
): Promise<string | null> {
  const needed = new Map<string, number>();
  // One fixed order, so two checkouts for the same sessions cannot wait for each other.
  for (const sessionId of [
    ...new Set(bookings.flatMap((booking) => booking.sessionId ?? [])),
  ].sort()) {
    await lockSession(tx, sessionId);
    await expireSessionHolds(tx, sessionId, now);
  }
  const current = await tx.booking.findMany({
    where: { id: { in: bookings.map((booking) => booking.id) } },
    include: { session: true },
  });
  for (const booking of current) {
    if (booking.status === BookingStatus.AWAITING_PAYMENT) continue;
    if (booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.COMPLETED)
      return "This booking was already paid for.";
    if (booking.status !== BookingStatus.EXPIRED || !booking.session)
      return "The booking was cancelled before the payment arrived.";
    if (booking.session.cancelledAt || booking.startAt <= now)
      return "This time is no longer running.";
    const seats = (needed.get(booking.session.id) ?? 0) + booking.guestCount;
    if (booking.session.seatsTaken + seats > booking.session.capacity)
      return "The payment arrived after the seats were released, and they are taken now.";
    needed.set(booking.session.id, seats);
  }
  for (const [sessionId, seats] of needed)
    if (!(await takeSeats(tx, sessionId, seats)))
      throw new Error("Seats changed while their session was locked.");
  await tx.booking.updateMany({
    where: { id: { in: current.map((booking) => booking.id) } },
    data: { status: BookingStatus.CONFIRMED, expiresAt: null },
  });
  for (const booking of bookings) await announceConfirmed(tx, booking);
  return null;
}
