/**
 * Checks guests in and pays the host out, on paid bookings in a real PostgreSQL database with a stand-in gateway.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch CLERK_SECRET_KEY=… CLERK_PUBLISHABLE_KEY=… pnpm exec tsx scripts/verify-check-ins.mts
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
});

const { prisma } = await import("../src/core/db");
const { cancelBooking, expireAndCompleteBookings, getBooking, listBookings } =
  await import("../src/modules/bookings/bookings.service");
const { holdSeats, listHostSessions } =
  await import("../src/modules/experiences/experiences.session-service");
const { startCheckout } = await import("../src/modules/payments/payments.service");
const { paymentRouter } = await import("../src/modules/payments/payments.routes");
const { checkIn, completeByGuest } = await import("../src/modules/experiences/experiences.tickets");
const { getEarnings, withdraw } = await import("../src/modules/earnings/earnings.service");
const { createReview, getReviewEligibility } =
  await import("../src/modules/reviews/reviews.service");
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
      clerkUserId: `checkin_${name}_${run}`,
      email: `${name}-${run}@example.test`,
      firstName: name,
    },
  });
  return { id: row.id, roles: ["CUSTOMER"], providerProfile: null };
}
const hostRow = await prisma.user.create({
  data: {
    clerkUserId: `checkin_host_${run}`,
    email: `checkin-host-${run}@example.test`,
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
    title: `Check-in test walk ${run}`,
    description: "Made by verify-check-ins.",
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
const HOUR = 3_600_000;
async function paid(user: BookingUser, guestCount = 2) {
  const booking = await hold(user, nextTime(), guestCount);
  const { id } = await startCheckout(user, [booking.id]);
  const { transactionId } = await prisma.checkout.findUniqueOrThrow({ where: { id } });
  await fetch(`${api}/ipn`, {
    method: "POST",
    body: new URLSearchParams(gateway.pay(transactionId)),
  });
  const saved = await getBooking(user, booking.id);
  assert.equal(saved.status, "CONFIRMED");
  assert.ok("ticketCode" in saved && saved.ticketCode);
  return {
    id: booking.id,
    code: saved.ticketCode,
    sessionId: saved.sessionId as string,
    startAt: saved.startAt,
    endAt: saved.endAt,
  };
}
const after = (date: Date, hours: number) => new Date(date.getTime() + hours * HOUR);
/** Moves a booking into the past, as the timers use the real clock. */
const finish = (id: string, hoursAgo: number) =>
  prisma.booking.update({
    where: { id },
    data: { startAt: after(new Date(), -hoursAgo - 1), endAt: after(new Date(), -hoursAgo) },
  });
const status = async (id: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
const row = async (id: string) =>
  (await getEarnings(hostUser)).bookings.find((item) => item.id === id);

try {
  await check("a ticket code appears after payment, for the guest only", async () => {
    const held = await hold(ana, nextTime());
    assert.equal((held as { ticketCode?: string | null }).ticketCode, null);
    const ticket = await paid(ana);
    assert.match(ticket.code, /^[ACDEFGHJKMNPQRTUVWXY34679]{8}$/);
    const hostSees = JSON.stringify([
      await getBooking(hostUser, ticket.id),
      await listBookings(hostUser, true),
      await listHostSessions(hostUser),
    ]);
    assert.ok(!hostSees.includes(ticket.code) && !hostSees.includes("ticketCode"));
  });

  await check("the host lets a guest in once, however often the code is typed", async () => {
    const ticket = await paid(ana);
    const answers = await Promise.all(
      Array.from({ length: 8 }, () =>
        checkIn(hostUser, ticket.code, ticket.sessionId, ticket.startAt),
      ),
    );
    assert.equal(answers.filter((answer) => answer.result === "LET_IN").length, 1);
    assert.equal(answers.filter((answer) => answer.result === "ALREADY_USED").length, 7);
    const typed = await checkIn(
      hostUser,
      ` ${ticket.code.slice(0, 4).toLowerCase()}-${ticket.code.slice(4)} `,
      undefined,
      ticket.startAt,
    );
    assert.ok(
      typed.result === "ALREADY_USED" && typed.guest.name === "ana" && typed.guest.guestCount === 2,
    );
    assert.equal(
      await prisma.notification.count({
        where: { userId: ana.id, relatedEntityId: ticket.id, title: "You are checked in" },
      }),
      1,
    );
    await assert.rejects(cancelBooking(ana, ticket.id), refused("CANCELLATION_NOT_ALLOWED"));
  });

  await check(
    "wrong time, wrong session, wrong host and cancelled tickets are turned away",
    async () => {
      const [ticket, other] = [await paid(ana), await paid(ben)];
      assert.equal(
        (await checkIn(hostUser, ticket.code, undefined, after(ticket.startAt, -2))).result,
        "WRONG_SESSION",
      );
      assert.equal(
        (await checkIn(hostUser, ticket.code, undefined, after(ticket.endAt, 1))).result,
        "WRONG_SESSION",
      );
      assert.equal(
        (await checkIn(hostUser, ticket.code, other.sessionId, ticket.startAt)).result,
        "WRONG_SESSION",
      );
      assert.deepEqual(await checkIn(hostUser, "AAAAAAAA", undefined, ticket.startAt), {
        result: "NOT_VALID",
      });
      const rival = await prisma.user.create({
        data: {
          clerkUserId: `checkin_rival_${run}`,
          email: `rival-${run}@example.test`,
          firstName: "Rival",
        },
      });
      const rivalProfile = await prisma.providerProfile.create({
        data: { userId: rival.id, verificationStatus: "VERIFIED", businessName: "Rival" },
      });
      assert.deepEqual(
        await checkIn(
          { id: rival.id, roles: ["PROVIDER"], providerProfile: rivalProfile },
          ticket.code,
          undefined,
          ticket.startAt,
        ),
        { result: "NOT_VALID" },
      );
      await assert.rejects(checkIn(ana, ticket.code), refused("FORBIDDEN"));
      await cancelBooking(ana, ticket.id);
      assert.deepEqual(await checkIn(hostUser, ticket.code, undefined, ticket.startAt), {
        result: "NOT_VALID",
      });
    },
  );

  await check(
    "money is released a day after a checked-in session, never without a check-in",
    async () => {
      const [came, recent, absent] = [await paid(ana), await paid(ana), await paid(ana)];
      for (const ticket of [came, recent])
        await checkIn(hostUser, ticket.code, undefined, ticket.startAt);
      await finish(came.id, 25);
      await finish(recent.id, 23);
      await finish(absent.id, 48);
      await expireAndCompleteBookings();
      assert.deepEqual(
        [await status(came.id), await status(recent.id), await status(absent.id)],
        ["COMPLETED", "CONFIRMED", "CONFIRMED"],
      );
      assert.deepEqual(
        [(await row(came.id))?.state, (await row(recent.id))?.state, (await row(absent.id))?.state],
        ["READY", "CHECKED_IN", "NOT_CHECKED_IN"],
      );
    },
  );

  await check("the guest can release it sooner, but only after the end", async () => {
    const ticket = await paid(ben);
    await assert.rejects(completeByGuest(ben, ticket.id), refused("NOT_FINISHED"));
    await assert.rejects(completeByGuest(ana, ticket.id), refused("BOOKING_NOT_FOUND"));
    await finish(ticket.id, 1);
    assert.equal((await completeByGuest(ben, ticket.id)).status, "COMPLETED");
    assert.equal((await completeByGuest(ben, ticket.id)).status, "COMPLETED");
  });

  await check("the host gets 88%, and a withdrawal never counts a booking twice", async () => {
    const before = await getEarnings(hostUser);
    // Two finished bookings of 1,700 taka each, less 12%.
    assert.equal(before.ready, "2992");
    assert.equal(before.commissionRate, 12);
    assert.deepEqual(
      [
        before.bookings[0].paid === "1700",
        before.bookings.every(
          (item) =>
            Number(item.commission) + Number(item.hostShare) + Number(item.refunded) ===
            Number(item.paid),
        ),
      ],
      [true, true],
    );
    const attempts = await Promise.allSettled([
      withdraw(hostUser),
      withdraw(hostUser),
      withdraw(hostUser),
    ]);
    assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
    for (const attempt of attempts)
      if (attempt.status === "rejected")
        assert.equal((attempt.reason as { code?: string }).code, "NOTHING_READY");
    const now = await getEarnings(hostUser);
    assert.deepEqual(
      [now.ready, now.paidOut, now.payouts.length, now.payouts[0].simulated, now.payouts[0].amount],
      ["0", "2992", 1, true, "2992"],
    );
    await assert.rejects(getEarnings(ana), refused("FORBIDDEN"));
  });

  await check("a late cancellation leaves the host 88% of the 20% that was kept", async () => {
    const ticket = await paid(ana);
    await prisma.booking.update({
      where: { id: ticket.id },
      data: { startAt: after(new Date(), 5) },
    });
    await cancelBooking(ana, ticket.id);
    const kept = await row(ticket.id);
    assert.deepEqual(
      [kept?.refunded, kept?.commission, kept?.hostShare, kept?.state],
      ["1360", "40.8", "299.2", "READY"],
    );
  });
  await check("a guest who attended can review the experience, and only once", async () => {
    const ticket = await paid(ben);
    const review = {
      bookingId: ticket.id,
      rating: 5,
      comment: "The host knew every stall and the food was wonderful.",
    };
    await assert.rejects(createReview(ben, review), refused("REVIEW_NOT_ELIGIBLE"));
    await checkIn(hostUser, ticket.code, undefined, ticket.startAt);
    await finish(ticket.id, 25);
    await expireAndCompleteBookings();
    const eligibility = await getReviewEligibility(ben, listing.id);
    assert.ok(eligibility.bookings.some((booking) => booking.id === ticket.id));
    await assert.rejects(createReview(ana, review), refused("REVIEW_NOT_ELIGIBLE"));
    assert.equal((await createReview(ben, review)).rating, 5);
    await assert.rejects(createReview(ben, review), refused("DUPLICATE_REVIEW"));
  });
  console.log(`${passed} checks passed.`);
} finally {
  gateway.close();
  server.close();
  await prisma.$disconnect();
}
