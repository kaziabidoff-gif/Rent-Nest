import {
  BookingStatus,
  CheckoutStatus,
  PaymentMethod,
  PaymentType,
  Prisma,
  UserRole,
  type Checkout,
} from "@prisma/client";
import { randomBytes } from "node:crypto";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { findStayProblem } from "../bookings/bookings.payment";
import { BookingError } from "../bookings/bookings.service";
import { GATEWAY, GatewayError, openSession, type GatewayConfig } from "./payments.gateway";
import { requireGateway } from "./payments.require-gateway";
import { closeUnpaid } from "./payments.settlement";

const MAX_BOOKINGS = 10;
/** SSLCommerz takes 10 to 500,000 taka at a time. */
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500_000;

/** The guest's held bookings, all still waiting for payment. Each is charged the price saved on it. */
async function loadPayableBookings(user: BookingUser, ids: string[], now: Date) {
  const bookings = await prisma.booking.findMany({
    where: { id: { in: ids }, customerId: user.id },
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
      "This booking is no longer held for you. Book again.",
    );
  // A session's seats are already counted; a stay is checked again, as its host may have closed the dates since.
  for (const booking of bookings.filter((item) => !item.sessionId)) {
    const problem = await findStayProblem(prisma, booking, now);
    if (problem) throw new BookingError(409, "BOOKING_UNAVAILABLE", problem);
  }
  return bookings;
}

type PayableBooking = Awaited<ReturnType<typeof loadPayableBookings>>[number];

function checkoutTotal(bookings: PayableBooking[]) {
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
  return total;
}

async function saveCheckout(user: BookingUser, bookings: PayableBooking[], total: Prisma.Decimal) {
  // Saved before the gateway hears of it, so no payment can ever arrive that we do not know.
  return prisma.checkout.create({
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
}

async function openPaymentPage(
  config: GatewayConfig,
  checkout: Checkout,
  total: Prisma.Decimal,
  bookings: PayableBooking[],
  customer: { firstName: string; lastName: string | null; email: string; phone: string | null },
) {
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
      "The payment page could not be opened. Your booking is still held, so please try again.",
    );
  }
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
  const bookings = await loadPayableBookings(user, ids, now);
  const total = checkoutTotal(bookings);
  const customer = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { firstName: true, lastName: true, email: true, phone: true },
  });
  const checkout = await saveCheckout(user, bookings, total);
  return openPaymentPage(config, checkout, total, bookings, customer);
}
