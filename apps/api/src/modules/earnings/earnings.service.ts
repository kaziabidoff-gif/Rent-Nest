import { BookingStatus, Prisma, UserRole } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { BookingError } from "../bookings/bookings.service";
import { COMMISSION_RATE } from "../experiences/experiences.tickets";
import { earningOf } from "./earnings.rules";

const include = {
  listing: { select: { title: true } },
  payments: {
    where: { paidAt: { not: null } },
    select: { status: true, amount: true, refunds: { select: { amount: true, status: true } } },
  },
} satisfies Prisma.BookingInclude;
const paidBookings = (providerId: string): Prisma.BookingWhereInput => ({
  listing: { providerId },
  payments: { some: { paidAt: { not: null } } },
});
/** Only experiences have a commission and a pretend withdrawal. Stays and venues wait for a business decision. */
const withdrawable = (providerId: string): Prisma.BookingWhereInput => ({
  ...paidBookings(providerId),
  sessionId: { not: null },
  commissionRate: { not: null },
});

function hostProfileId(user: BookingUser) {
  if (
    !user.roles.includes(UserRole.PROVIDER) ||
    !user.providerProfile ||
    user.providerProfile.verificationStatus !== "VERIFIED"
  )
    throw new BookingError(403, "FORBIDDEN", "A verified host account is required.");
  return user.providerProfile.id;
}

/** Everything is added up from bookings, payments and refunds each time; no total is stored that could drift. */
export async function getEarnings(user: BookingUser, now = new Date()) {
  const providerId = hostProfileId(user);
  const [bookings, payouts] = await Promise.all([
    prisma.booking.findMany({
      where: paidBookings(providerId),
      include,
      orderBy: { startAt: "desc" },
    }),
    prisma.payout.findMany({
      where: { providerId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, amount: true, simulated: true, createdAt: true },
    }),
  ]);
  const rows = bookings.map((booking) => ({ booking, ...earningOf(booking, now) }));
  const sum = (values: Prisma.Decimal[]) =>
    values.reduce((total, value) => total.add(value), new Prisma.Decimal(0)).toString();
  const total = (...states: string[]) =>
    sum(
      rows
        .filter((row) => row.booking.sessionId && states.includes(row.state))
        .map((row) => row.hostShare),
    );
  const stillToCome = rows.filter(
    (row) => row.booking.status !== BookingStatus.CANCELLED && row.booking.endAt > now,
  );
  return {
    currency: "BDT",
    commissionRate: COMMISSION_RATE,
    paid: sum(rows.map((row) => row.paid)),
    upcoming: sum(stillToCome.map((row) => row.paid.sub(row.refunded))),
    refunded: sum(rows.map((row) => row.refunded)),
    ready: total("READY"),
    waiting: total("UPCOMING", "NOT_CHECKED_IN", "CHECKED_IN"),
    paidOut: total("PAID_OUT"),
    bookings: rows
      .slice(0, 100)
      .map(({ booking, paid, refunded, commission, hostShare, state }) => ({
        id: booking.id,
        reference: booking.bookingReference,
        title: booking.listing.title,
        startAt: booking.startAt,
        guestCount: booking.guestCount,
        experience: booking.sessionId !== null,
        paid: paid.toString(),
        refunded: refunded.toString(),
        commission: commission.toString(),
        hostShare: hostShare.toString(),
        state,
      })),
    payouts: payouts.map((payout) => ({ ...payout, amount: payout.amount.toString() })),
  };
}

/** Takes out everything that is ready. The prototype only writes this down: no money is sent anywhere. */
export async function withdraw(user: BookingUser, now = new Date()) {
  const providerId = hostProfileId(user);
  return prisma.$transaction(async (tx) => {
    // Two taps at once take turns, so the same booking is never paid out twice.
    await tx.$queryRaw`SELECT id FROM provider_profiles WHERE id = ${providerId}::uuid FOR UPDATE`;
    const bookings = await tx.booking.findMany({
      where: { ...withdrawable(providerId), payoutId: null },
      include,
    });
    const ready = bookings
      .map((booking) => ({ id: booking.id, ...earningOf(booking, now) }))
      .filter((row) => row.state === "READY");
    const amount = ready.reduce((sum, row) => sum.add(row.hostShare), new Prisma.Decimal(0));
    if (amount.lte(0))
      throw new BookingError(409, "NOTHING_READY", "There is nothing ready to withdraw yet.");
    const payout = await tx.payout.create({ data: { providerId, amount } });
    await tx.booking.updateMany({
      where: { id: { in: ready.map((row) => row.id) } },
      data: { payoutId: payout.id },
    });
    return {
      id: payout.id,
      amount: amount.toString(),
      simulated: payout.simulated,
      bookings: ready.length,
    };
  });
}
