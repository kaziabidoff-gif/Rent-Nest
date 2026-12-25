import {
  BookingStatus,
  CheckoutStatus,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  Prisma,
  UserRole,
} from "@prisma/client";
import { randomBytes } from "node:crypto";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { bookingInclude, BookingError, type BookingResult } from "../bookings/bookings.service";
import {
  expireSessionHolds,
  lockSession,
  SEAT_TRANSACTION,
  takeSeats,
} from "../experiences/experiences.seats";
import { announceConfirmed } from "../experiences/experiences.session-service";
import {
  findPayment,
  GATEWAY,
  gatewayConfig,
  GatewayError,
  openSession,
  validatePayment,
  type GatewayConfig,
  type GatewayPayment,
} from "./payments.gateway";

const MAX_BOOKINGS = 10;
/** SSLCommerz takes 10 to 500,000 taka at a time. */
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500_000;
const MINUTE_MS = 60_000;
/** How long we keep asking about a payment nobody told us about. */
const GIVE_UP_AFTER_MS = 24 * 60 * MINUTE_MS;
const RECHECK_EVERY_MS = 5 * MINUTE_MS;

function requireGateway(): GatewayConfig {
  const config = gatewayConfig();
  if (!config)
    throw new BookingError(503, "PAYMENTS_NOT_CONFIGURED", "Payments are not set up yet.");
  return config;
}

/** Opens one payment page for one or more held bookings of the same guest. */
export async function startCheckout(user: BookingUser, bookingIds: string[], now = new Date()) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new BookingError(403, "FORBIDDEN", "A customer role is required to pay.");
  const ids = [...new Set(bookingIds)];
  if (!ids.length || ids.length > MAX_BOOKINGS)
    throw new BookingError(
      400,
      "VALIDATION_ERROR",
      `Choose between 1 and ${MAX_BOOKINGS} bookings to pay for.`,
    );
  const config = requireGateway();
  const bookings = await prisma.booking.findMany({
    where: { id: { in: ids }, customerId: user.id, sessionId: { not: null } },
    include: { listing: { select: { title: true } } },
  });
  if (bookings.length !== ids.length)
    throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (bookings.some((booking) => booking.status === BookingStatus.CONFIRMED))
    throw new BookingError(409, "ALREADY_PAID", "This booking is already confirmed.");
  if (
    bookings.some(
      (booking) =>
        booking.status !== BookingStatus.AWAITING_PAYMENT ||
        !booking.expiresAt ||
        booking.expiresAt <= now,
    )
  )
    throw new BookingError(
      409,
      "HOLD_EXPIRED",
      "These seats are no longer held for you. Choose a time again.",
    );
  const total = bookings.reduce(
    (sum, booking) => sum.add(booking.totalPrice),
    new Prisma.Decimal(0),
  );
  if (total.lt(MIN_AMOUNT) || total.gt(MAX_AMOUNT))
    throw new BookingError(
      422,
      "AMOUNT_NOT_SUPPORTED",
      `Online payments must be between BDT ${MIN_AMOUNT} and BDT ${MAX_AMOUNT.toLocaleString("en")}.`,
    );

  const customer = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { firstName: true, lastName: true, email: true, phone: true },
  });
  // Saved before the gateway hears of it, so no payment can ever arrive that we do not know.
  const checkout = await prisma.checkout.create({
    data: {
      customerId: user.id,
      transactionId: `RN${randomBytes(13).toString("hex").toUpperCase()}`,
      gatewayName: GATEWAY,
      amount: total,
      payments: {
        create: bookings.map((booking) => ({
          bookingId: booking.id,
          customerId: user.id,
          amount: booking.totalPrice,
          paymentType: PaymentType.BOOKING,
          paymentMethod: PaymentMethod.ONLINE,
          gatewayName: GATEWAY,
        })),
      },
    },
  });
  try {
    const session = await openSession(config, {
      transactionId: checkout.transactionId,
      amount: total.toFixed(2),
      description: bookings.map((booking) => booking.listing.title).join(", "),
      items: bookings.length,
      customer: {
        name: [customer.firstName, customer.lastName].filter(Boolean).join(" "),
        email: customer.email,
        phone: customer.phone,
      },
    });
    await prisma.checkout.update({
      where: { id: checkout.id },
      data: { gatewaySessionKey: session.sessionKey || null },
    });
    return { id: checkout.id, paymentUrl: session.url };
  } catch (error) {
    if (!(error instanceof GatewayError)) throw error;
    console.error("[payments]", error.message);
    await closeUnpaid(checkout.id, CheckoutStatus.FAILED);
    throw new BookingError(
      502,
      "PAYMENT_GATEWAY_UNAVAILABLE",
      "The payment page could not be opened. Your seats are still held, so please try again.",
    );
  }
}

async function closeUnpaid(checkoutId: string, status: "FAILED" | "CANCELLED" | "EXPIRED") {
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

const eventId = (validationId: string) => `${GATEWAY}:${validationId}`.slice(0, 191);

/** Money has arrived: give the guest every booking of the checkout, or none and record a full refund. */
async function settle(checkoutId: string, payment: GatewayPayment, now = new Date()) {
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
    const isOurOrder = payment.transactionId === checkout.transactionId;
    if (
      !isOurOrder ||
      payment.currency !== checkout.currency ||
      !/^\d+(\.\d+)?$/.test(payment.amount) ||
      !checkout.amount.equals(payment.amount)
    ) {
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
    if (!problem) return;
    const payments = await tx.payment.findMany({
      where: { checkoutId },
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
        relatedEntityId: bookings[0]?.id,
      },
    });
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

/** The guest's view of one payment. While it is open, this also asks the gateway, so a lost notification cannot leave them waiting. */
export async function getCheckout(user: BookingUser, id: string, now = new Date()) {
  const find = () =>
    prisma.checkout.findFirst({
      where: { id, customerId: user.id },
      include: {
        payments: {
          select: {
            bookingId: true,
            booking: { select: { listing: { select: { title: true } } } },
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
  return {
    id: checkout.id,
    status: checkout.status,
    amount: checkout.amount.toString(),
    currency: checkout.currency,
    paidAt: checkout.paidAt,
    bookings: checkout.payments.map((payment) => ({
      id: payment.bookingId,
      title: payment.booking?.listing.title ?? "",
    })),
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
