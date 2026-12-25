/**
 * Pays for shared seats against a real PostgreSQL database and a stand-in gateway, through the HTTP routes the gateway uses.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch CLERK_SECRET_KEY=… CLERK_PUBLISHABLE_KEY=… pnpm exec tsx scripts/verify-payments.mts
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
const PORT = 4191;
Object.assign(process.env, {
  SSLCOMMERZ_STORE_ID: "teststore",
  SSLCOMMERZ_STORE_PASSWORD: "secret-pass",
  SSLCOMMERZ_BASE_URL: `http://localhost:${PORT}`,
  WEB_URL: "http://web.test",
});

const { prisma } = await import("../src/core/db");
const { cancelBooking, getBooking } = await import("../src/modules/bookings/bookings.service");
const { cancelSession, holdSeats } =
  await import("../src/modules/experiences/experiences.session-service");
const { getCheckout, recheckOpenCheckouts, startCheckout } =
  await import("../src/modules/payments/payments.service");
const { paymentRouter } = await import("../src/modules/payments/payments.routes");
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
async function person(name: string): Promise<BookingUser> {
  const row = await prisma.user.create({
    data: {
      clerkUserId: `pay_${name}_${run}`,
      email: `${name}-${run}@example.test`,
      firstName: name,
    },
  });
  return { id: row.id, roles: ["CUSTOMER"], providerProfile: null };
}
const hostRow = await prisma.user.create({
  data: {
    clerkUserId: `pay_host_${run}`,
    email: `pay-host-${run}@example.test`,
    firstName: "Host",
  },
});
const profile = await prisma.providerProfile.create({
  data: { userId: hostRow.id, verificationStatus: "VERIFIED", businessName: "Verify Host" },
});
const hostUser: BookingUser = {
  id: hostRow.id,
  roles: ["PROVIDER", "CUSTOMER"],
  providerProfile: profile,
};
const [ana, ben] = [await person("ana"), await person("ben")];
const listing = await prisma.listing.create({
  data: {
    providerId: profile.id,
    title: `Payment test walk ${run}`,
    description: "Made by verify-payments.",
    listingType: "EXPERIENCE",
    propertyType: "OTHER",
    status: "PUBLISHED",
    address: "7 Hidden Lane",
    city: "Dhaka",
    price: "850",
    experienceDetails: {
      create: {
        category: "FOOD",
        durationMinutes: 60,
        cutoffMinutes: 60,
        maxGuests: 4,
        hostStory: "Test",
        itinerary: [],
        meetingPoint: "Blue gate",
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
const firstDay = new Date(Date.now() + 3 * 86_400_000 + 6 * 3_600_000).toISOString().slice(0, 10);
let hour = 0;
/** A fresh session for every check. */
const nextTime = () => new Date(`${firstDay}T${String(hour++).padStart(2, "0")}:00:00+06:00`);
const hold = (user: BookingUser, startAt: Date, guestCount = 2) =>
  holdSeats(user, { listingId: listing.id, startAt, guestCount });
async function checkout(user: BookingUser, ...bookingIds: string[]) {
  const { id, paymentUrl } = await startCheckout(user, bookingIds);
  return { ...(await prisma.checkout.findUniqueOrThrow({ where: { id } })), paymentUrl };
}
const send = (path: "ipn" | "return", fields: Record<string, string>) =>
  fetch(`${api}/${path}`, {
    method: "POST",
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
const status = async (id: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
const expire = async (id: string) => {
  await prisma.booking.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
};
const seatsTaken = async (startAt: Date) =>
  (
    await prisma.experienceSession.findUniqueOrThrow({
      where: { listingId_startAt: { listingId: listing.id, startAt } },
    })
  ).seatsTaken;
const refunds = async (checkoutId: string) =>
  (await prisma.refund.findMany({ where: { payment: { checkoutId } } })).reduce(
    (sum, row) => sum + Number(row.amount),
    0,
  );

try {
  await check("a paid booking is confirmed once, however often the gateway says so", async () => {
    const booking = await hold(ana, nextTime());
    const paying = await checkout(ana, booking.id);
    assert.equal(paying.amount.toString(), "1700");
    assert.ok(paying.transactionId.length <= 30);
    const payment = gateway.pay(paying.transactionId);
    const answers = await Promise.all(Array.from({ length: 10 }, () => send("ipn", payment)));
    assert.deepEqual(
      answers.map((answer) => answer.status),
      Array(10).fill(200),
    );
    const back = await send("return", payment);
    assert.equal(back.status, 303);
    assert.equal(back.headers.get("location"), `http://web.test/checkout/${paying.id}`);
    assert.equal(await status(booking.id), "CONFIRMED");
    assert.equal(await prisma.paymentEvent.count({ where: { checkoutId: paying.id } }), 1);
    assert.equal(
      await prisma.notification.count({
        where: { userId: ana.id, relatedEntityId: booking.id, title: "Booking confirmed" },
      }),
      1,
    );
    const view = await getBooking(ana, booking.id);
    assert.deepEqual(view.payment, { paid: "1700", refund: null, refundSent: false });
    assert.equal((await getCheckout(ana, paying.id)).status, "PAID");
    await assert.rejects(getCheckout(ben, paying.id), refused("CHECKOUT_NOT_FOUND"));
    await assert.rejects(startCheckout(ana, [booking.id]), refused("ALREADY_PAID"));
  });

  await check("a made-up success message confirms nothing", async () => {
    const booking = await hold(ana, nextTime());
    const paying = await checkout(ana, booking.id);
    await send("ipn", {
      status: "VALID",
      tran_id: paying.transactionId,
      val_id: "invented",
      amount: "1700",
      currency: "BDT",
    });
    await send("return", { status: "VALID", tran_id: paying.transactionId });
    assert.equal(await status(booking.id), "AWAITING_PAYMENT");
    // A real payment for something cheaper, replayed against this booking.
    const cheap = await hold(ana, nextTime(), 1);
    const cheapPaying = await checkout(ana, cheap.id);
    const real = gateway.pay(cheapPaying.transactionId);
    await send("ipn", { ...real, tran_id: paying.transactionId });
    assert.equal(await status(booking.id), "AWAITING_PAYMENT");
    assert.equal((await send("ipn", { tran_id: "UNKNOWN", val_id: "x" })).status, 404);
    assert.equal((await send("ipn", {})).status, 400);
  });

  await check("a payment of the wrong amount or currency confirms nothing", async () => {
    for (const change of [
      { amount: "10.00", currency_amount: "10.00" },
      { currency_type: "USD" },
    ]) {
      const booking = await hold(ana, nextTime());
      const paying = await checkout(ana, booking.id);
      await send("ipn", gateway.pay(paying.transactionId, change));
      assert.equal(await status(booking.id), "AWAITING_PAYMENT");
      assert.equal(
        await prisma.paymentEvent.count({
          where: { checkoutId: paying.id, eventType: "AMOUNT_MISMATCH" },
        }),
        1,
      );
    }
  });

  await check("an answer about another order number confirms nothing", async () => {
    const booking = await hold(ana, nextTime());
    const paying = await checkout(ana, booking.id);
    const payment = gateway.pay(paying.transactionId);
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) =>
      String(input).includes("merchantTransIDvalidationAPI")
        ? Response.json({ APIConnect: "DONE", element: [{ ...payment, tran_id: "ANOTHERORDER" }] })
        : realFetch(input, init);
    try {
      await send("ipn", { tran_id: paying.transactionId });
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal(await status(booking.id), "AWAITING_PAYMENT");
  });

  await check("one payment covers several bookings, or none of them", async () => {
    const [first, second] = [await hold(ana, nextTime()), await hold(ana, nextTime(), 1)];
    const paying = await checkout(ana, first.id, second.id);
    assert.equal(paying.amount.toString(), "2550");
    await send("ipn", gateway.pay(paying.transactionId));
    assert.deepEqual([await status(first.id), await status(second.id)], ["CONFIRMED", "CONFIRMED"]);
    const [thirdTime, fourthTime] = [nextTime(), nextTime()];
    const [third, fourth] = [await hold(ana, thirdTime), await hold(ana, fourthTime)];
    const both = await checkout(ana, third.id, fourth.id);
    await cancelBooking(ana, fourth.id);
    await send("ipn", gateway.pay(both.transactionId));
    assert.equal(await status(third.id), "AWAITING_PAYMENT");
    assert.equal(await seatsTaken(thirdTime), 2);
    assert.equal((await getCheckout(ana, both.id)).status, "REFUND_DUE");
    assert.equal(await refunds(both.id), 3400);
    await assert.rejects(startCheckout(ben, [third.id]), refused("BOOKING_NOT_FOUND"));
  });

  await check("a late payment takes the seats again when they are free", async () => {
    const time = nextTime();
    const booking = await hold(ana, time);
    const paying = await checkout(ana, booking.id);
    await expire(booking.id);
    await assert.rejects(startCheckout(ana, [booking.id]), refused("HOLD_EXPIRED"));
    await send("ipn", gateway.pay(paying.transactionId));
    assert.equal(await status(booking.id), "CONFIRMED");
    assert.equal(await seatsTaken(time), 2);
  });

  await check("a late payment is refunded in full when someone else has the seats", async () => {
    const time = nextTime();
    const booking = await hold(ana, time);
    const paying = await checkout(ana, booking.id);
    await expire(booking.id);
    await hold(ben, time, 4);
    const payment = gateway.pay(paying.transactionId);
    await Promise.all([send("ipn", payment), send("return", payment)]);
    assert.equal(await status(booking.id), "EXPIRED");
    assert.equal(await seatsTaken(time), 4);
    assert.equal(await refunds(paying.id), 1700);
    assert.equal(
      await prisma.notification.count({
        where: { userId: ana.id, relatedEntityId: booking.id, title: "Payment to be refunded" },
      }),
      1,
    );
  });

  await check("paying twice for the same booking refunds the second payment", async () => {
    const booking = await hold(ana, nextTime());
    const [one, two] = [await checkout(ana, booking.id), await checkout(ana, booking.id)];
    await Promise.all([
      send("ipn", gateway.pay(one.transactionId)),
      send("ipn", gateway.pay(two.transactionId)),
    ]);
    assert.equal(await status(booking.id), "CONFIRMED");
    assert.equal((await refunds(one.id)) + (await refunds(two.id)), 1700);
    // Charged twice inside one payment page: kept on record for a person to look at.
    const paid = await prisma.checkout.findFirstOrThrow({
      where: { id: { in: [one.id, two.id] }, status: "PAID" },
    });
    await send("ipn", gateway.pay(paid.transactionId));
    assert.equal(
      await prisma.paymentEvent.count({
        where: { checkoutId: paid.id, eventType: "SECOND_CHARGE" },
      }),
      1,
    );
  });

  await check(
    "a failed or cancelled attempt keeps the seats, and the guest can try again",
    async () => {
      const booking = await hold(ana, nextTime());
      for (const result of ["FAILED", "CANCELLED"]) {
        const paying = await checkout(ana, booking.id);
        await send("return", { status: result, tran_id: paying.transactionId });
        assert.equal((await getCheckout(ana, paying.id)).status, result);
      }
      const paying = await checkout(ana, booking.id);
      const payment = gateway.pay(paying.transactionId);
      // Someone claims it failed, but the gateway knows better.
      await send("return", { status: "FAILED", tran_id: paying.transactionId });
      assert.equal(await status(booking.id), "CONFIRMED");
      void payment;
    },
  );

  await check("a payment is found even when no notification arrives", async () => {
    const booking = await hold(ana, nextTime());
    const paying = await checkout(ana, booking.id);
    gateway.pay(paying.transactionId);
    assert.equal((await getCheckout(ana, paying.id)).status, "PAID");
    assert.equal(await status(booking.id), "CONFIRMED");
    const other = await hold(ana, nextTime());
    const closed = await checkout(ana, other.id);
    gateway.pay(closed.transactionId);
    await recheckOpenCheckouts(new Date(Date.now() + 6 * 60_000));
    assert.equal(await status(other.id), "CONFIRMED");
  });

  await check(
    "older payments that never finish cannot stop a newer one from being found",
    async () => {
      const hourAgo = new Date(Date.now() - 3_600_000);
      await prisma.checkout.createMany({
        data: Array.from({ length: 20 }, (_, index) => ({
          customerId: ben.id,
          transactionId: `STUCK${run}${index}`,
          gatewayName: "SSLCOMMERZ",
          amount: "1",
          createdAt: hourAgo,
        })),
      });
      const booking = await hold(ana, nextTime());
      const paying = await checkout(ana, booking.id);
      gateway.pay(paying.transactionId);
      // The timer runs every minute.
      for (const minutes of [6, 7])
        await recheckOpenCheckouts(new Date(Date.now() + minutes * 60_000));
      assert.equal(await status(booking.id), "CONFIRMED");
      await prisma.checkout.deleteMany({ where: { transactionId: { startsWith: `STUCK${run}` } } });
    },
  );

  await check("the gateway being down loses nothing", async () => {
    const booking = await hold(ana, nextTime());
    const paying = await checkout(ana, booking.id);
    const payment = gateway.pay(paying.transactionId);
    gateway.state.down = true;
    assert.equal((await send("ipn", payment)).status, 502);
    assert.equal(
      (await send("return", payment)).headers.get("location"),
      `http://web.test/checkout/${paying.id}`,
    );
    await assert.rejects(startCheckout(ana, [booking.id]), refused("PAYMENT_GATEWAY_UNAVAILABLE"));
    assert.equal(await status(booking.id), "AWAITING_PAYMENT");
    gateway.state.down = false;
    assert.equal((await send("ipn", payment)).status, 200);
    assert.equal(await status(booking.id), "CONFIRMED");
  });

  await check("a payment the bank marks as risky is not confirmed", async () => {
    const booking = await hold(ana, nextTime());
    const paying = await checkout(ana, booking.id);
    await send("ipn", gateway.pay(paying.transactionId, { risk_level: "1" }));
    assert.equal(await status(booking.id), "AWAITING_PAYMENT");
    assert.equal(await refunds(paying.id), 1700);
  });

  await check(
    "cancelling refunds by the rules: all a day before, 75% later, all when the host cancels",
    async () => {
      const paid = async (user: BookingUser, time: Date) => {
        const booking = await hold(user, time, 1);
        const paying = await checkout(user, booking.id);
        await send("ipn", gateway.pay(paying.transactionId));
        return { booking, paying };
      };
      const early = await paid(ana, nextTime());
      await cancelBooking(ana, early.booking.id);
      assert.equal(await refunds(early.paying.id), 850);
      assert.equal((await getBooking(ana, early.booking.id)).payment?.refund, "850");
      const late = await paid(ana, nextTime());
      await prisma.booking.update({
        where: { id: late.booking.id },
        data: { startAt: new Date(Date.now() + 5 * 3_600_000) },
      });
      await cancelBooking(ana, late.booking.id);
      assert.equal(await refunds(late.paying.id), 637.5);
      const time = nextTime();
      const [a, b] = [await paid(ana, time), await paid(ben, time)];
      const session = await prisma.experienceSession.findUniqueOrThrow({
        where: { listingId_startAt: { listingId: listing.id, startAt: time } },
      });
      await cancelSession(hostUser, session.id, "Heavy rain");
      assert.deepEqual([await refunds(a.paying.id), await refunds(b.paying.id)], [850, 850]);
    },
  );

  await check("the store password never reaches the database", async () => {
    const rows = await prisma.$queryRaw<
      Array<{ found: bigint }>
    >`SELECT count(*) AS found FROM payment_events WHERE payload::text LIKE '%secret-pass%'`;
    assert.equal(Number(rows[0].found), 0);
  });
  console.log(`${passed} checks passed.`);
} finally {
  gateway.close();
  server.close();
  await prisma.$disconnect();
}
