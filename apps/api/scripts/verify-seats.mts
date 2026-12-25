/**
 * Books shared seats against a real PostgreSQL database, including many guests at the same moment.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch pnpm exec tsx scripts/verify-seats.mts
 * It writes rows and leaves them there, so it refuses any database that is not on this machine.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname;
if (!["localhost", "127.0.0.1"].includes(host))
  throw new Error("Use a throwaway database on localhost.");
process.env.SIMULATED_PAYMENTS = "true";

const { prisma } = await import("../src/core/db");
const { availabilityService } = await import("../src/modules/availability/availability.service");
const { cancelBooking, expireAndCompleteBookings, getBooking } =
  await import("../src/modules/bookings/bookings.service");
const { cancelSession, checkSeats, holdSeats, listHostSessions } =
  await import("../src/modules/experiences/experiences.session-service");
const { confirmWithoutPayment } = await import("../src/modules/payments/payments.simulated");
type BookingUser = import("../src/modules/auth/auth.require-user").BookingUser;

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
      clerkUserId: `seats_${name}_${run}`,
      email: `${name}-${run}@example.test`,
      firstName: name,
    },
  });
  return { id: row.id, roles: ["CUSTOMER"], providerProfile: null };
}
const hostRow = await prisma.user.create({
  data: {
    clerkUserId: `seats_host_${run}`,
    email: `seats-host-${run}@example.test`,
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
const crowd = await Promise.all(Array.from({ length: 50 }, (_, index) => person(`guest${index}`)));
const [ana, ben, chi] = crowd;

const listing = await prisma.listing.create({
  data: {
    providerId: profile.id,
    title: `Seat test walk ${run}`,
    description: "Made by verify-seats.",
    listingType: "EXPERIENCE",
    propertyType: "OTHER",
    status: "PUBLISHED",
    address: "7 Hidden Lane",
    city: "Dhaka",
    price: "850",
    experienceDetails: {
      create: {
        category: "FOOD",
        durationMinutes: 120,
        cutoffMinutes: 180,
        maxGuests: 10,
        hostStory: "Test",
        itinerary: [],
        meetingPoint: "Blue gate",
      },
    },
    availabilityRules: {
      create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        startTime: new Date("1970-01-01T00:00:00Z"),
        endTime: new Date("1970-01-01T22:00:00Z"),
      })),
    },
  },
});

const DAY = 86_400_000;
const firstDay = new Date(Date.now() + 3 * DAY + 6 * 3_600_000).toISOString().slice(0, 10);
const at = (hour: number) => new Date(`${firstDay}T${String(hour).padStart(2, "0")}:00:00+06:00`);
const seats = (startAt: Date, guestCount: number) => ({
  listingId: listing.id,
  startAt,
  guestCount,
});
const sessionAt = (startAt: Date) =>
  prisma.experienceSession.findUniqueOrThrow({
    where: { listingId_startAt: { listingId: listing.id, startAt } },
  });
const slotAt = async (startAt: Date) =>
  (await availabilityService.getSlots(listing.id, firstDay)).slots.find(
    (slot) => slot.startAt === startAt.toISOString(),
  ) as { status: string; seatsLeft?: number } | undefined;
/** The seat count must always equal the seats of live bookings. */
async function consistent(startAt: Date) {
  const session = await sessionAt(startAt);
  const live = await prisma.booking.aggregate({
    where: { sessionId: session.id, status: { in: ["AWAITING_PAYMENT", "CONFIRMED"] } },
    _sum: { guestCount: true },
  });
  assert.equal(session.seatsTaken, live._sum.guestCount ?? 0);
  return session.seatsTaken;
}
async function race(startAt: Date, sizes: number[]) {
  const results = await Promise.allSettled(
    sizes.map((size, index) => holdSeats(crowd[index], seats(startAt, size))),
  );
  for (const result of results)
    if (result.status === "rejected")
      assert.equal(
        (result.reason as { code?: string }).code,
        "NOT_ENOUGH_SEATS",
        String(result.reason),
      );
  return results.filter((result) => result.status === "fulfilled").length;
}

try {
  await check("50 guests ask for 10 seats at the same moment: exactly 10 get one", async () => {
    assert.equal(await race(at(8), Array(50).fill(1)), 10);
    assert.equal(await consistent(at(8)), 10);
    assert.deepEqual(
      [(await slotAt(at(8)))?.status, (await slotAt(at(8)))?.seatsLeft],
      ["BOOKED", 0],
    );
  });
  await check("50 groups of 1 to 4 at the same moment never pass 10 seats", async () => {
    await race(
      at(10),
      Array.from({ length: 50 }, (_, index) => (index % 4) + 1),
    );
    assert.ok((await consistent(at(10))) <= 10);
  });
  await check("strangers share a session, and the price is per person", async () => {
    const mine = await holdSeats(ana, seats(at(12), 3));
    const theirs = await holdSeats(ben, seats(at(12), 2));
    assert.deepEqual([mine.totalPrice, theirs.totalPrice], ["2550", "1700"]);
    assert.deepEqual(
      mine.lines.map((line) => [line.unit, line.quantity, line.unitAmount]),
      [["PERSON", "3", "850.00"]],
    );
    assert.equal(await consistent(at(12)), 5);
    assert.equal((await slotAt(at(12)))?.seatsLeft, 5);
    assert.deepEqual(
      [
        (await checkSeats(seats(at(12), 6))).available,
        (await checkSeats(seats(at(12), 5))).available,
      ],
      [false, true],
    );
  });
  await check(
    "choosing again replaces the guest's own hold, and a repeated request changes nothing",
    async () => {
      const key = randomUUID();
      const first = await holdSeats(ana, seats(at(12), 4), key);
      assert.equal(await consistent(at(12)), 6);
      assert.equal((await holdSeats(ana, seats(at(12), 4), key)).id, first.id);
      const twins = await Promise.all(
        [1, 2, 3].map(() => holdSeats(chi, seats(at(12), 1), `same-request-${run}`)),
      );
      assert.equal(new Set(twins.map((booking) => booking.id)).size, 1);
      assert.equal(await consistent(at(12)), 7);
    },
  );
  await check("a hold that is not confirmed in 10 minutes frees its seats", async () => {
    const hold = await holdSeats(ana, seats(at(14), 10));
    assert.equal((await checkSeats(seats(at(14), 1))).available, false);
    await prisma.booking.update({
      where: { id: hold.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await slotAt(at(14)))?.seatsLeft, 10);
    await assert.rejects(confirmWithoutPayment(ana, hold.id), refused("HOLD_EXPIRED"));
    await holdSeats(ben, seats(at(14), 10));
    assert.equal((await getBooking(ana, hold.id)).status, "EXPIRED");
    await prisma.booking.updateMany({
      where: { listingId: listing.id, startAt: at(14), status: "AWAITING_PAYMENT" },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await Promise.all([expireAndCompleteBookings(), expireAndCompleteBookings()]);
    assert.equal(await consistent(at(14)), 0);
  });
  await check(
    "confirming reveals the meeting place; cancelling gives the seats back once",
    async () => {
      const hold = await holdSeats(ana, seats(at(16), 4));
      assert.equal(hold.meetingPlace, null);
      const confirmed = await confirmWithoutPayment(ana, hold.id);
      assert.deepEqual(
        [confirmed.status, confirmed.meetingPlace],
        ["CONFIRMED", { address: "7 Hidden Lane", meetingPoint: "Blue gate" }],
      );
      const attempts = await Promise.allSettled([
        cancelBooking(ana, hold.id),
        cancelBooking(ana, hold.id),
        cancelBooking(ana, hold.id),
      ]);
      assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
      assert.equal(await consistent(at(16)), 0);
    },
  );
  await check("the cut-off, the timetable and the host's own booking are refused", async () => {
    const beforeStart = (minutes: number) => new Date(at(18).getTime() - minutes * 60_000);
    assert.equal((await checkSeats(seats(at(18), 1), beforeStart(179))).available, false);
    assert.equal((await checkSeats(seats(at(18), 1), beforeStart(181))).available, true);
    await assert.rejects(holdSeats(ana, seats(at(9), 1)), refused("SESSION_UNAVAILABLE"));
    await assert.rejects(holdSeats(hostUser, seats(at(18), 1)), refused("OWN_LISTING"));
    await assert.rejects(holdSeats(ana, seats(at(18), 11)), refused("CAPACITY_EXCEEDED"));
  });
  await check("the host sees confirmed guests, then calls the session off", async () => {
    const hold = await holdSeats(ana, seats(at(18), 2));
    await confirmWithoutPayment(ana, hold.id);
    await holdSeats(ben, seats(at(18), 3));
    const shown = (await listHostSessions(hostUser)).find(
      (session) => session.startAt.getTime() === at(18).getTime(),
    );
    assert.deepEqual(
      [
        shown?.confirmedSeats,
        shown?.heldSeats,
        shown?.guests.map((guest) => [guest.name, guest.guestCount]),
      ],
      [2, 3, [["guest0", 2]]],
    );
    await assert.rejects(listHostSessions(ana), refused("FORBIDDEN"));
    assert.equal((await cancelSession(hostUser, shown!.id, "Heavy rain")).cancelledBookings, 2);
    assert.equal((await getBooking(ana, hold.id)).status, "CANCELLED");
    assert.equal((await slotAt(at(18)))?.status, "BLOCKED");
    await assert.rejects(holdSeats(chi, seats(at(18), 1)), refused("SESSION_UNAVAILABLE"));
  });
  await check("without the prototype switch nobody can skip payment", async () => {
    const hold = await holdSeats(ana, seats(at(20), 1));
    process.env.SIMULATED_PAYMENTS = "";
    await assert.rejects(confirmWithoutPayment(ana, hold.id), refused("PAYMENTS_NOT_CONFIGURED"));
  });
  console.log(`${passed} checks passed.`);
} finally {
  await prisma.$disconnect();
}
