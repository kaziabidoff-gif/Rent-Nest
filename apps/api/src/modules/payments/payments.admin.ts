import { NotificationType, PaymentStatus, Prisma, RefundStatus } from "@prisma/client";
import { prisma } from "../../core/db";
import { recordAudit } from "../admin/admin.audit";
import { BookingError } from "../bookings/bookings.service";

const MAX_NOTE = 500;
const person = { select: { firstName: true, lastName: true, email: true } } as const;
const fullName = (user: { firstName: string; lastName: string | null }) =>
  [user.firstName, user.lastName].filter(Boolean).join(" ");

/** Who is owed, how much and why. The ones still to send come first. */
export async function listRefunds() {
  const rows = await prisma.refund.findMany({
    include: {
      processedBy: person,
      payment: {
        select: {
          currency: true,
          customer: person,
          checkout: { select: { transactionId: true, bankTransactionId: true } },
          booking: {
            select: { bookingReference: true, listing: { select: { title: true } } },
          },
        },
      },
    },
    // PENDING sorts before SUCCESS and FAILED in the database's enum order.
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
  return rows.map((row) => ({
    id: row.id,
    amount: row.amount.toString(),
    currency: row.payment.currency,
    reason: row.reason,
    status: row.status,
    createdAt: row.createdAt,
    guest: { name: fullName(row.payment.customer), email: row.payment.customer.email },
    listingTitle: row.payment.booking?.listing.title ?? "",
    bookingReference: row.payment.booking?.bookingReference ?? "",
    bankTransactionId: row.payment.checkout?.bankTransactionId ?? "",
    processedBy: row.processedBy ? fullName(row.processedBy) : null,
    processedAt: row.processedAt,
    note: row.note,
  }));
}

/** An admin has sent the money back by hand. Records who, when and their note. */
export async function markRefunded(
  adminId: string,
  refundId: string,
  rawNote: unknown,
  now = new Date(),
) {
  const note = typeof rawNote === "string" ? rawNote.trim() : "";
  if (!note || note.length > MAX_NOTE)
    throw new BookingError(
      400,
      "VALIDATION_ERROR",
      `Write a note of at most ${MAX_NOTE} characters about how the money was sent.`,
    );
  await prisma.$transaction(async (tx) => {
    const changed = await tx.refund.updateMany({
      where: { id: refundId, status: RefundStatus.PENDING },
      data: { status: RefundStatus.SUCCESS, processedById: adminId, processedAt: now, note },
    });
    if (!changed.count)
      throw new BookingError(
        409,
        "REFUND_NOT_PENDING",
        "This refund was already marked, or does not exist.",
      );
    const refund = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      include: {
        payment: {
          select: {
            id: true,
            amount: true,
            currency: true,
            customerId: true,
            bookingId: true,
            refunds: { where: { status: RefundStatus.SUCCESS }, select: { amount: true } },
          },
        },
      },
    });
    const { payment } = refund;
    const sent = payment.refunds.reduce(
      (total, row) => total.add(row.amount),
      new Prisma.Decimal(0),
    );
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: sent.gte(payment.amount)
          ? PaymentStatus.REFUNDED
          : PaymentStatus.PARTIALLY_REFUNDED,
      },
    });
    await tx.notification.create({
      data: {
        userId: payment.customerId,
        title: "Refund sent",
        message: `Your test refund of ${payment.currency} ${refund.amount} has been marked as sent.`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: payment.bookingId,
      },
    });
    await recordAudit(tx, {
      adminId,
      action: "REFUND_MARKED",
      targetType: "REFUND",
      targetId: refundId,
      summary: `Marked a refund of ${payment.currency} ${refund.amount} as sent.`,
    });
  });
}
