/**
 * Pays for stays and venues against a real PostgreSQL database and a stand-in gateway, through the HTTP routes the gateway uses.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch CLERK_SECRET_KEY=… CLERK_PUBLISHABLE_KEY=… pnpm exec tsx scripts/verify-stay-payments.mts
 * It writes rows and leaves them there, so it refuses any database that is not on this machine.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import express from "express";
import { startFakeGateway } from "./fake-sslcommerz.mts";

if (
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname,
  )
)
  throw new Error("Use a throwaway database on localhost.");
const PORT = 4192;
Object.assign(process.env, {
  SSLCOMMERZ_STORE_ID: "teststore",
  SSLCOMMERZ_STORE_PASSWORD: "secret-pass",
  SSLCOMMERZ_BASE_URL: `http://localhost:${PORT}`,
  WEB_URL: "http://web.test",
  RESEND_API_KEY: "",
});

const { prisma } = await import("../src/core/db");
const bookingsService = await import("../src/modules/bookings/bookings.service");
const { cancelBooking, cancelByHost, createBooking, decideBooking, listBookings } = bookingsService;
const { expireAndCompleteBookings } = bookingsService;
const { getCheckout, startCheckout } = await import("../src/modules/payments/payments.service");
const { listRefunds, markRefunded } = await import("../src/modules/payments/payments.admin");
const { paymentRouter } = await import("../src/modules/payments/payments.routes");
const { getEarnings, withdraw } = await import("../src/modules/earnings/earnings.service");
type BookingUser = import("../src/modules/auth/auth.require-user").BookingUser;

const gateway = await startFakeGateway(PORT);
const server = express().use("/api/v1/payments", paymentRouter).listen(0);
const api = `http://localhost:${(server.address() as AddressInfo).port}/api/v1/payments/sslcommerz`;
const run = randomUUID().slice(0, 8);
let passed = 0;
async function check(name: string, body: () => Promise<void>) {
  await body();
  passed += 1;
  console.log(`ok - ${name}`);
}
const refused = (code: string) => (error: unknown) => (error as { code?: string }).code === code;
const person = (name: string) =>
  prisma.user.create({
    data: {
      clerkUserId: `stay_${name}_${run}`,
      email: `${name}-${run}@example.test`,
      firstName: name,
    },
  });
const guestUser = async (name: string): Promise<BookingUser> => ({
  id: (await person(name)).id,
  roles: ["CUSTOMER"],
  providerProfile: null,
});
const hostRow = await person("host");
const profile = await prisma.providerProfile.create({
  data: { userId: hostRow.id, verificationStatus: "VERIFIED", businessName: "Verify Host" },
});
const host: BookingUser = { id: hostRow.id, roles: ["PROVIDER"], providerProfile: profile };
const [ana, ben] = [await guestUser("ana"), await guestUser("ben")];
const admin = await person("admin");

const HOUR = 3_600_000;
const firstDay = new Date(Date.now() + 3 * 24 * HOUR).toISOString().slice(0, 10);
/** A venue open all day, booked by the hour. */
async function venue(instantBooking = false) {
  return prisma.listing.create({
    data: {
      providerId: profile.id,
      title: `Hall ${randomUUID().slice(0, 6)}`,
      description: "Made by verify-stay-payments.",
      listingType: "SHORT_TERM",
      propertyType: "VENUE",
      status: "PUBLISHED",
      address: "Test road",
      city: "Dhaka",
      price: "500",
      shortTermDetails: {
        create: {
          category: "PARTY_HALL",
          pricingUnit: "HOUR",
          durationUnit: "HOUR",
          capacity: 10,
          minimumDuration: 1,
          maximumDuration: 4,
          instantBooking,
        },
      },
      availabilityRules: {
        create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          startTime: new Date("1970-01-01T00:00:00Z"),
          endTime: new Date("1970-01-01T23:00:00Z"),
        })),
      },
    },
  });
}
const period = {
  startAt: new Date(`${firstDay}T10:00:00+06:00`),
  endAt: new Date(`${firstDay}T12:00:00+06:00`),
  guestCount: 2,
};
const book = (user: BookingUser, listingId: string) =>
  createBooking(user, { listingId, ...period });
/** A request the host accepted, waiting for payment. */
async function accepted(user: BookingUser, listingId: string) {
  const { id } = await book(user, listingId);
  return decideBooking(host, id, "approve");
}
const find = (id: string) => prisma.booking.findUniqueOrThrow({ where: { id } });
const status = async (id: string) => (await find(id)).status;
const expire = async (id: string) => {
  await prisma.booking.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
};
const startsIn = async (id: string, hours: number) => {
  await prisma.booking.update({
    where: { id },
    data: {
      startAt: new Date(Date.now() + hours * HOUR),
      endAt: new Date(Date.now() + (hours + 1) * HOUR),
    },
  });
};
async function checkout(user: BookingUser, bookingId: string) {
  const { id } = await startCheckout(user, [bookingId]);
  return prisma.checkout.findUniqueOrThrow({ where: { id } });
}
const send = (fields: Record<string, string>) =>
  fetch(`${api}/ipn`, { method: "POST", body: new URLSearchParams(fields) });
async function paid(user: BookingUser, listingId: string) {
  const booking = await accepted(user, listingId);
  const paying = await checkout(user, booking.id);
  await send(gateway.pay(paying.transactionId));
  return booking;
}
const checkoutStatus = async (id: string) =>
  (await prisma.checkout.findUniqueOrThrow({ where: { id } })).status;
const refundsOf = async (bookingId: string) =>
  prisma.refund.findMany({ where: { payment: { bookingId } } });
const told = async (userId: string, bookingId: string, title: string) =>
  prisma.notification.count({ where: { userId, relatedEntityId: bookingId, title } });

try {
  await check("accepting holds the dates for 24 hours and charges the saved price", async () => {
    const hall = await venue();
    const booking = await accepted(ana, hall.id);
    assert.equal(booking.status, "AWAITING_PAYMENT");
    const hoursLeft = (booking.expiresAt!.getTime() - Date.now()) / HOUR;
    assert.ok(hoursLeft > 23.9 && hoursLeft <= 24, String(hoursLeft));
    await assert.rejects(book(ben, hall.id), refused("BOOKING_PERIOD_UNAVAILABLE"));
    await prisma.listing.update({ where: { id: hall.id }, data: { price: "9999" } });
    const paying = await checkout(ana, booking.id);
    assert.equal(paying.amount.toString(), "1000");
    await send(gateway.pay(paying.transactionId));
    assert.equal(await status(booking.id), "CONFIRMED");
    assert.equal((await find(booking.id)).ticketCode, null);
    assert.equal(await told(host.id, booking.id, "Booking paid"), 1);
  });

  await check("the hold ends at the start when that is under 24 hours away", async () => {
    const hall = await venue();
    const { id } = await book(ana, hall.id);
    await startsIn(id, 5);
    const booking = await decideBooking(host, id, "approve");
    assert.deepEqual(booking.expiresAt, (await find(id)).startAt);
  });

  await check("instant booking goes straight to a 10 minute hold the host never sees", async () => {
    const hall = await venue(true);
    const booking = await book(ana, hall.id);
    assert.equal(booking.status, "AWAITING_PAYMENT");
    const minutes = (booking.expiresAt!.getTime() - Date.now()) / 60_000;
    assert.ok(minutes > 9.9 && minutes <= 10, String(minutes));
    assert.ok(!(await listBookings(host, true)).some((item) => item.id === booking.id));
    assert.equal(await prisma.notification.count({ where: { relatedEntityId: booking.id } }), 0);
    await expire(booking.id);
    await expireAndCompleteBookings();
    assert.equal(await status(booking.id), "EXPIRED");
    assert.equal(await told(ana.id, booking.id, "Payment time ran out"), 1);
    assert.equal(await told(host.id, booking.id, "Payment time ran out"), 0);
    await book(ben, hall.id);
  });

  await check("an unpaid accepted booking expires, frees the dates and tells both", async () => {
    const hall = await venue();
    const booking = await accepted(ana, hall.id);
    await expire(booking.id);
    await expireAndCompleteBookings();
    assert.equal(await status(booking.id), "EXPIRED");
    for (const user of [ana, host])
      assert.equal(await told(user.id, booking.id, "Payment time ran out"), 1);
    await assert.rejects(startCheckout(ana, [booking.id]), refused("HOLD_EXPIRED"));
    await book(ben, hall.id);
  });

  await check("20 people taking the same instant dates at once: one gets them", async () => {
    const hall = await venue(true);
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, index) => book(index % 2 ? ana : ben, hall.id)),
    );
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  });

  await check("two people paying for the same dates at once never both succeed", async () => {
    for (let round = 0; round < 5; round += 1) {
      const hall = await venue(true);
      // Ana opens the payment page, her hold runs out, and Ben takes the same dates.
      const first = await book(ana, hall.id);
      const anaPaying = await checkout(ana, first.id);
      await expire(first.id);
      const second = await book(ben, hall.id);
      const benPaying = await checkout(ben, second.id);
      await expire(second.id);
      await expireAndCompleteBookings();
      const payments = [anaPaying, benPaying].map((row) => gateway.pay(row.transactionId));
      await Promise.all(payments.map(send));
      const states = [await status(first.id), await status(second.id)];
      assert.equal(states.filter((state) => state === "CONFIRMED").length, 1, String(states));
      const results = [await checkoutStatus(anaPaying.id), await checkoutStatus(benPaying.id)];
      assert.deepEqual([...results].sort(), ["PAID", "REFUND_DUE"]);
    }
  });

  await check("a late payment loses to the guest who holds the dates now", async () => {
    const hall = await venue(true);
    const first = await book(ana, hall.id);
    const anaPaying = await checkout(ana, first.id);
    await expire(first.id);
    const second = await book(ben, hall.id);
    await send(gateway.pay(anaPaying.transactionId));
    assert.equal(await checkoutStatus(anaPaying.id), "REFUND_DUE");
    assert.equal(await status(second.id), "AWAITING_PAYMENT");
    assert.equal((await refundsOf(first.id))[0]?.amount.toString(), "1000");
  });

  await check("paying twice for one booking confirms once and refunds the other", async () => {
    const hall = await venue();
    const booking = await accepted(ana, hall.id);
    const payings = [await checkout(ana, booking.id), await checkout(ana, booking.id)];
    await Promise.all(payings.map((row) => send(gateway.pay(row.transactionId))));
    const results = await Promise.all(payings.map((row) => checkoutStatus(row.id)));
    assert.deepEqual(results.sort(), ["PAID", "REFUND_DUE"]);
    assert.equal(await status(booking.id), "CONFIRMED");
  });

  await check("a failed or cancelled payment keeps the hold and can be tried again", async () => {
    for (const outcome of ["FAILED", "CANCELLED"] as const) {
      const hall = await venue();
      const booking = await accepted(ana, hall.id);
      const paying = await checkout(ana, booking.id);
      await send({ status: outcome, tran_id: paying.transactionId });
      const view = await getCheckout(ana, paying.id);
      assert.equal(view.status, outcome);
      assert.deepEqual(view.heldUntil, booking.expiresAt);
      assert.equal(await status(booking.id), "AWAITING_PAYMENT");
      await checkout(ana, booking.id);
    }
  });

  await check("dates the host closed after accepting cannot be paid for", async () => {
    const hall = await venue();
    const booking = await accepted(ana, hall.id);
    await prisma.blockedPeriod.create({
      data: { listingId: hall.id, startAt: period.startAt, endAt: period.endAt },
    });
    await assert.rejects(startCheckout(ana, [booking.id]), refused("BOOKING_UNAVAILABLE"));
  });

  await check("cancelling early returns everything, late returns 75%", async () => {
    const early = await paid(ana, (await venue()).id);
    await cancelBooking(ana, early.id);
    assert.equal((await refundsOf(early.id))[0]?.amount.toString(), "1000");
    const late = await paid(ana, (await venue()).id);
    await startsIn(late.id, 5);
    await cancelBooking(ana, late.id);
    assert.equal(await status(late.id), "CANCELLED");
    assert.equal((await refundsOf(late.id))[0]?.amount.toString(), "750");
  });

  await check("a host who cancels late still returns everything", async () => {
    const booking = await paid(ana, (await venue()).id);
    await startsIn(booking.id, 5);
    await assert.rejects(cancelByHost(ana, booking.id, "no"), refused("FORBIDDEN"));
    await cancelByHost(host, booking.id, "The hall flooded.");
    assert.equal(await status(booking.id), "CANCELLED");
    assert.equal((await refundsOf(booking.id))[0]?.amount.toString(), "1000");
    assert.equal(await told(ana.id, booking.id, "The host cancelled"), 1);
  });

  await check("an admin marks a refund sent once, with who, when and a note", async () => {
    const [waiting] = await listRefunds();
    assert.equal(waiting.status, "PENDING");
    await assert.rejects(markRefunded(admin.id, waiting.id, " "), refused("VALIDATION_ERROR"));
    await markRefunded(admin.id, waiting.id, "Sent from the sandbox panel.");
    await assert.rejects(
      markRefunded(admin.id, waiting.id, "again"),
      refused("REFUND_NOT_PENDING"),
    );
    const row = await prisma.refund.findUniqueOrThrow({
      where: { id: waiting.id },
      include: { payment: true },
    });
    assert.deepEqual(
      [row.status, row.processedById, row.note, row.payment.status],
      ["SUCCESS", admin.id, "Sent from the sandbox panel.", "REFUNDED"],
    );
    assert.ok(row.processedAt);
    assert.equal(await prisma.adminAuditLog.count({ where: { targetId: waiting.id } }), 1);
  });

  await check("earnings show paid, upcoming and refunded, with no stay withdrawal", async () => {
    const earnings = await getEarnings(host);
    const total = async (model: "payment" | "refund") => {
      const where = { listing: { providerId: profile.id } };
      const rows =
        model === "payment"
          ? await prisma.payment.findMany({ where: { paidAt: { not: null }, booking: where } })
          : await prisma.refund.findMany({ where: { payment: { booking: where } } });
      return rows.reduce((sum, row) => sum + Number(row.amount), 0);
    };
    assert.equal(Number(earnings.paid), await total("payment"));
    assert.equal(Number(earnings.refunded), await total("refund"));
    assert.ok(Number(earnings.upcoming) > 0);
    assert.equal(earnings.ready, "0");
    await assert.rejects(withdraw(host), refused("NOTHING_READY"));
  });

  console.log(`\n${passed} checks passed.`);
} finally {
  server.close();
  gateway.close();
  await prisma.$disconnect();
}
