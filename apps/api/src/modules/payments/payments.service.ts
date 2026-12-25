import { BookingStatus, CheckoutStatus } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { BookingError } from "../bookings/bookings.service";
import { findPayment, gatewayConfig, GatewayError, validatePayment } from "./payments.gateway";
import { requireGateway } from "./payments.require-gateway";
import { closeUnpaid, eventId, settle } from "./payments.settlement";

// Also offered here, so callers have one place to import payments from.
export { startCheckout } from "./payments.checkout";

const MINUTE_MS = 60_000;
/** How long we keep asking about a payment nobody told us about. */
const GIVE_UP_AFTER_MS = 24 * 60 * MINUTE_MS;
const RECHECK_EVERY_MS = 5 * MINUTE_MS;

/** What the browser or the notification said. Never trusted: it only tells us what to ask the gateway. */
export type GatewayHint = { transactionId: string; validationId?: string; status?: string };

/**
 * Handles everything the gateway tells us, in any order and any number of times.
 * Returns the checkout's ID, or null for a payment that is not ours.
 */
export async function handleGatewayHint(hint: GatewayHint): Promise<string | null> {
  const config = requireGateway();
  const checkout = await prisma.checkout.findUnique({
    where: { transactionId: hint.transactionId },
  });
  if (!checkout) return null;
  // Settled and nothing new to learn. A different validation ID could be a second charge, so that one is looked at.
  if (
    checkout.paidAt &&
    (!hint.validationId ||
      (await prisma.paymentEvent.count({ where: { gatewayEventId: eventId(hint.validationId) } })))
  )
    return checkout.id;

  let payment = hint.validationId ? await validatePayment(config, hint.validationId) : null;
  if (payment && payment.transactionId !== checkout.transactionId) payment = null;
  payment ??= await findPayment(config, checkout.transactionId);
  if (payment) await settle(checkout.id, payment);
  else if (hint.status === "FAILED" || hint.status === "CANCELLED" || hint.status === "EXPIRED")
    await closeUnpaid(checkout.id, hint.status);
  else
    await prisma.checkout.update({ where: { id: checkout.id }, data: { checkedAt: new Date() } });
  return checkout.id;
}

/** The guest's view of one payment. While it is open, this also asks the gateway, so a lost notification cannot leave them waiting. */
export async function getCheckout(user: BookingUser, id: string, now = new Date()) {
  const find = () =>
    prisma.checkout.findFirst({
      where: { id, customerId: user.id },
      include: {
        payments: {
          select: {
            bookingId: true,
            booking: {
              select: { status: true, expiresAt: true, listing: { select: { title: true } } },
            },
          },
        },
      },
    });
  let checkout = await find();
  if (!checkout) throw new BookingError(404, "CHECKOUT_NOT_FOUND", "Payment not found.");
  if (
    checkout.status === CheckoutStatus.PENDING &&
    gatewayConfig() &&
    (!checkout.checkedAt || now.getTime() - checkout.checkedAt.getTime() > 5_000)
  ) {
    try {
      await handleGatewayHint({ transactionId: checkout.transactionId });
      checkout = (await find()) ?? checkout;
    } catch (error) {
      if (!(error instanceof GatewayError)) throw error;
      console.error("[payments]", error.message);
    }
  }
  const bookings = checkout.payments.map((payment) => ({
    id: payment.bookingId,
    title: payment.booking?.listing.title ?? "",
  }));
  // "Try again" is offered only while every booking is still held; the earliest deadline is the one that counts.
  const deadlines = checkout.payments.map((payment) =>
    payment.booking?.status === BookingStatus.AWAITING_PAYMENT ? payment.booking.expiresAt : null,
  );
  const held = deadlines.every((deadline) => deadline !== null && deadline > now);
  return {
    id: checkout.id,
    status: checkout.status,
    amount: checkout.amount.toString(),
    currency: checkout.currency,
    paidAt: checkout.paidAt,
    bookings,
    heldUntil: held
      ? new Date(Math.min(...deadlines.map((deadline) => deadline!.getTime())))
      : null,
  };
}

/** Asks about payments whose notification never came; runs on the booking timer. */
export async function recheckOpenCheckouts(now = new Date()) {
  if (!gatewayConfig()) return;
  const before = new Date(now.getTime() - RECHECK_EVERY_MS);
  const open = await prisma.checkout.findMany({
    where: {
      status: CheckoutStatus.PENDING,
      createdAt: { lte: before },
      OR: [{ checkedAt: null }, { checkedAt: { lte: before } }],
    },
    orderBy: [{ checkedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: 20,
  });
  for (const checkout of open) {
    // Noted before asking, so a payment that never settles goes to the back of the line instead of holding up newer ones.
    await prisma.checkout.update({ where: { id: checkout.id }, data: { checkedAt: now } });
    try {
      await handleGatewayHint({
        transactionId: checkout.transactionId,
        status:
          now.getTime() - checkout.createdAt.getTime() > GIVE_UP_AFTER_MS ? "EXPIRED" : undefined,
      });
    } catch (error) {
      if (!(error instanceof GatewayError)) throw error;
      console.error("[payments]", error.message);
    }
  }
}

export async function findCheckoutId(transactionId: string): Promise<string | null> {
  return (
    (await prisma.checkout.findUnique({ where: { transactionId }, select: { id: true } }))?.id ??
    null
  );
}
