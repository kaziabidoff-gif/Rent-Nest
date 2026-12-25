/**
 * Books venues and stays against a real PostgreSQL database and checks the saved prices.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch pnpm exec tsx scripts/verify-bookings.mts
 * It writes rows and leaves them there, so it refuses any database that is not on this machine.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Prisma } from "@prisma/client";
import express from "express";

const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname;
if (!["localhost", "127.0.0.1"].includes(host))
  throw new Error("Use a throwaway database on localhost.");

const { prisma } = await import("../src/core/db");
const { availabilityRouter } = await import("../src/modules/bookings/bookings.routes");
const { createBooking, decideBooking } = await import("../src/modules/bookings/bookings.service");
const { availabilityService } = await import("../src/modules/availability/availability.service");
type BookingUser = import("../src/modules/auth/auth.require-user").BookingUser;

const run = randomUUID().slice(0, 8);
let passed = 0;
async function check(name: string, body: () => Promise<void>) {
  await body();
  passed += 1;
  console.log(`ok - ${name}`);
}

const person = (name: string) =>
  prisma.user.create({
    data: {
      clerkUserId: `verify_${name}_${run}`,
      email: `${name}-${run}@example.test`,
      firstName: name,
    },
  });
const [hostRow, guestRow, otherRow] = [
  await person("host"),
  await person("guest"),
  await person("other"),
];
const profile = await prisma.providerProfile.create({
  data: { userId: hostRow.id, verificationStatus: "VERIFIED", businessName: "Verify Host" },
});
const hostUser: BookingUser = { id: hostRow.id, roles: ["PROVIDER"], providerProfile: profile };
const guest: BookingUser = { id: guestRow.id, roles: ["CUSTOMER"], providerProfile: null };
const other: BookingUser = { id: otherRow.id, roles: ["CUSTOMER"], providerProfile: null };

type Details = Prisma.ShortTermDetailsCreateWithoutListingInput;
type Extra = Prisma.ListingExtraChargeCreateWithoutListingInput;
async function listing(
  title: string,
  price: string,
  details: Partial<Details>,
  extras: Extra[] = [],
) {
  const everyDay = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: new Date("1970-01-01T09:00:00Z"),
    endTime: new Date("1970-01-01T21:00:00Z"),
  }));
  return prisma.listing.create({
    data: {
      providerId: profile.id,
      title: `${title} ${run}`,
      description: "Made by verify-bookings.",
      listingType: "SHORT_TERM",
      propertyType: "VENUE",
      status: "PUBLISHED",
      address: "Test road",
      city: "Dhaka",
      price,
      shortTermDetails: {
        create: {
          category: "PARTY_HALL",
          pricingUnit: "HOUR",
          durationUnit: "HOUR",
          capacity: 10,
          minimumDuration: 1,
          maximumDuration: 4,
          ...details,
        },
      },
      extraCharges: { create: extras },
      availabilityRules: { create: everyDay },
    },
    include: { extraCharges: true },
  });
}

const DAY = 86_400_000;
const firstDay = new Date(Date.now() + 3 * DAY + 6 * 3_600_000).toISOString().slice(0, 10);
/** Dhaka wall-clock time, `days` after the first test day. */
const at = (clock: string, days = 0) =>
  new Date(new Date(`${firstDay}T${clock}:00+06:00`).getTime() + days * DAY);

const app = express();
app.use("/listings", availabilityRouter);
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/listings`;
type Period = { startAt: Date; endAt: Date };
async function priceCheck(id: string, period: Period, guestCount: number, extraIds: string[] = []) {
  const query = new URLSearchParams({
    startAt: period.startAt.toISOString(),
    endAt: period.endAt.toISOString(),
    guestCount: String(guestCount),
    extraChargeIds: extraIds.join(","),
  });
  const response = await fetch(`${base}/${id}/availability?${query}`);
  return { status: response.status, body: await response.json() };
}
/** Prices, then books, and checks both agree with each other, the expected total and the saved lines. */
async function book(
  id: string,
  period: Period,
  guestCount: number,
  expected: number,
  extraIds: string[] = [],
) {
  const { body } = await priceCheck(id, period, guestCount, extraIds);
  assert.equal(Number(body.data?.totalPrice), expected, JSON.stringify(body));
  const booking = await createBooking(guest, {
    listingId: id,
    ...period,
    guestCount,
    extraChargeIds: extraIds,
  });
  assert.equal(Number(booking.totalPrice), expected);
  assert.deepEqual(booking.lines, body.data.lines);
  assert.equal(
    booking.lines.reduce((sum, line) => sum + Number(line.amount), 0),
    expected,
  );
  return booking;
}
const refused = (code: string) => (error: unknown) => (error as { code?: string }).code === code;

try {
  for (const minutes of [45, 90, 120]) {
    await check(`${minutes}-minute session at 500 costs 500`, async () => {
      const item = await listing(`Session ${minutes}`, "500", {
        pricingUnit: "SESSION",
        sessionDurationMinutes: minutes,
        maximumDuration: 2,
      });
      const startAt = at("09:00");
      const slots = await availabilityService.getSlots(item.id, firstDay);
      assert.equal(slots.slots[0].startAt, startAt.toISOString());
      await book(
        item.id,
        { startAt, endAt: new Date(startAt.getTime() + minutes * 60_000) },
        2,
        500,
      );
    });
  }

  const hall = await listing("Hall", "2000", {}, [
    { name: "Cleaning", amount: "300", chargeType: "FLAT", isMandatory: true },
    { name: "Lights", amount: "100", chargeType: "PER_HOUR" },
    { name: "Snacks", amount: "50", chargeType: "PER_PERSON" },
  ]);
  const extraId = (name: string) => hall.extraCharges.find((extra) => extra.name === name)!.id;
  await check("hall at 2000 plus a mandatory 300 costs 2300", async () => {
    await book(hall.id, { startAt: at("09:00"), endAt: at("10:00") }, 1, 2300);
  });
  await check("chosen extras are added: 2 hours, 4 guests costs 4700", async () => {
    await book(hall.id, { startAt: at("11:00"), endAt: at("13:00") }, 4, 4700, [
      extraId("Lights"),
      extraId("Snacks"),
    ]);
  });
  await check("too many guests, an unknown extra and too many hours are refused", async () => {
    const free = { startAt: at("14:00"), endAt: at("15:00") };
    assert.equal((await priceCheck(hall.id, free, 11)).body.error.code, "CAPACITY_EXCEEDED");
    assert.equal(
      (await priceCheck(hall.id, free, 1, [randomUUID()])).body.error.code,
      "UNKNOWN_EXTRA_CHARGE",
    );
    assert.equal((await priceCheck(hall.id, free, 1, ["not-an-id"])).status, 400);
    assert.equal(
      (await priceCheck(hall.id, { startAt: at("14:00"), endAt: at("19:00") }, 1)).body.error.code,
      "INVALID_DURATION",
    );
  });
  await check("a later price change leaves the saved booking alone", async () => {
    const booking = await book(hall.id, { startAt: at("16:00"), endAt: at("17:00") }, 1, 2300);
    await prisma.listing.update({
      where: { id: hall.id },
      data: { price: "9999", extraCharges: { deleteMany: {} } },
    });
    const saved = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: { lines: true },
    });
    assert.equal(Number(saved.totalPrice), 2300);
    assert.equal(saved.lines.length, 2);
  });

  const stay = await listing("Stay", "5000", {
    category: "SHORT_STAY_FLAT",
    pricingUnit: "DAY",
    durationUnit: "NIGHT",
    maximumDuration: 2,
    checkInTime: new Date("1970-01-01T14:00:00Z"),
    checkOutTime: new Date("1970-01-01T12:00:00Z"),
  });
  await check("two nights at 5000 costs 10000, and the host can approve it", async () => {
    const booking = await book(stay.id, { startAt: at("14:00"), endAt: at("12:00", 2) }, 2, 10000);
    assert.equal((await decideBooking(hostUser, booking.id, "approve")).status, "AWAITING_PAYMENT");
  });
  await check(
    "an overlapping stay is refused; the next guest can arrive on check-out day",
    async () => {
      await assert.rejects(
        createBooking(other, {
          listingId: stay.id,
          startAt: at("14:00", 1),
          endAt: at("12:00", 2),
          guestCount: 1,
        }),
        refused("BOOKING_PERIOD_UNAVAILABLE"),
      );
      await book(stay.id, { startAt: at("14:00", 2), endAt: at("12:00", 3) }, 1, 5000);
    },
  );

  await check("20 people booking the same hour at once: exactly one gets it", async () => {
    const item = await listing("Race", "100", {});
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, index) =>
        createBooking(index % 2 ? guest : other, {
          listingId: item.id,
          startAt: at("09:00"),
          endAt: at("10:00"),
          guestCount: 1,
        }),
      ),
    );
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of results)
      if (result.status === "rejected")
        assert.ok(refused("BOOKING_PERIOD_UNAVAILABLE")(result.reason), String(result.reason));
    assert.equal(await prisma.booking.count({ where: { listingId: item.id } }), 1);
  });
  console.log(`\n${passed} checks passed.`);
} finally {
  server.close();
  await prisma.$disconnect();
}
