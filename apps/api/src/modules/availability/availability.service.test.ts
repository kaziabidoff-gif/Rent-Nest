import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "@prisma/client";
import type { BookingUser } from "../auth/auth.require-user";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const LISTING_ID = "b1000000-0000-4000-8000-000000000001";
const time = (value: string) => new Date(`1970-01-01T${value}:00.000Z`);
const NOW = new Date("2026-12-19T04:00:00Z");
const provider: BookingUser = {
  id: "provider-user",
  roles: ["PROVIDER"],
  providerProfile: { id: "pp", verificationStatus: "VERIFIED" } as BookingUser["providerProfile"],
};
const customer: BookingUser = { id: "customer-user", roles: ["CUSTOMER"], providerProfile: null };

type Overrides = {
  rules?: Array<{ dayOfWeek: number; startTime: Date; endTime: Date; isAvailable: boolean }>;
  unit?: "HOUR" | "NIGHT" | "DAY";
  verified?: string;
  type?: "SHORT_TERM" | "LONG_TERM";
  bookingCount?: number;
  visitCount?: number;
  blockCount?: number;
  deleteCount?: number;
  owned?: boolean;
};

async function setup(options: Overrides = {}) {
  const { createAvailabilityService } = await import("./availability.service");
  const calls = { transactions: 0, created: [] as unknown[], blockCreates: [] as unknown[] };
  const rules =
    options.rules ??
    [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: time("09:00"),
      endTime: time("12:00"),
      isAvailable: true,
    }));
  const listing = {
    id: LISTING_ID,
    title: "Hall",
    listingType: options.type ?? "SHORT_TERM",
    status: "PUBLISHED",
    area: "Gulshan",
    city: "Dhaka",
    shortTermDetails: {
      durationUnit: options.unit ?? "HOUR",
      sessionDurationMinutes: null,
      checkInTime: null,
      checkOutTime: null,
      minimumDuration: 1,
      maximumDuration: 4,
    },
    provider: { userId: provider.id, verificationStatus: options.verified ?? "VERIFIED" },
    availabilityRules: rules,
    blockedPeriods: [],
  };
  const database = {
    listing: {
      findFirst: async ({ where }: { where: { provider?: unknown } }) =>
        where.provider && options.owned === false ? null : listing,
      findMany: async () => [],
    },
    booking: {
      findMany: async () => [],
      findFirst: async () => null,
      count: async () => options.bookingCount ?? 0,
    },
    blockedPeriod: {
      findMany: async () => [],
      count: async () => options.blockCount ?? 0,
      deleteMany: async () => ({ count: options.deleteCount ?? 0 }),
      create: async ({ data }: { data: { startAt: Date; endAt: Date; reason: string | null } }) => {
        calls.blockCreates.push(data);
        return { id: "block-1", ...data };
      },
    },
    propertyVisit: { findMany: async () => [], count: async () => options.visitCount ?? 0 },
    availabilityRule: {
      deleteMany: (args: unknown) => ({ op: "delete", args }),
      createMany: (args: unknown) => {
        calls.created.push(args);
        return { op: "create", args };
      },
    },
    $transaction: async (operations: unknown[]) => {
      calls.transactions += 1;
      return operations;
    },
  } as unknown as PrismaClient;
  return { service: createAvailabilityService(database), calls };
}

test("calendar for an hourly venue reports slot mode, status days and readiness", async () => {
  const { service } = await setup();
  const calendar = await service.getCalendar(LISTING_ID, "2026-12", 1, NOW);
  assert.equal(calendar.mode, "SLOTS");
  assert.equal(calendar.slotMinutes, 60);
  assert.equal(calendar.openForBooking, true);
  assert.equal(calendar.days.length, 31);
  assert.equal(calendar.days.find((day) => day.date === "2026-12-21")?.status, "AVAILABLE");
  assert.equal(calendar.days.find((day) => day.date === "2026-12-18")?.status, "PAST");
});

test("calendar for a night listing uses stay mode with default check-in/out times", async () => {
  const { service } = await setup({ unit: "NIGHT" });
  const calendar = await service.getCalendar(LISTING_ID, "2026-12", 2, NOW);
  assert.equal(calendar.mode, "STAYS");
  assert.equal(calendar.checkInTime, "14:00");
  assert.equal(calendar.checkOutTime, "12:00");
  assert.equal(calendar.days.length, 62);
});

test("a listing with no weekly hours is not open for booking and says why", async () => {
  const { service } = await setup({ rules: [] });
  const calendar = await service.getCalendar(LISTING_ID, "2026-12", 1, NOW);
  assert.equal(calendar.openForBooking, false);
  assert.equal(calendar.closedReason, "NO_HOURS");
  assert.ok(calendar.days.every((day) => day.status === "CLOSED" || day.status === "PAST"));
  const unverified = await (
    await setup({ verified: "PENDING" })
  ).service.getCalendar(LISTING_ID, "2026-12", 1, NOW);
  assert.equal(unverified.closedReason, "PROVIDER_NOT_VERIFIED");
});

test("calendar rejects bad month and span; slots reject stay listings and bad dates", async () => {
  const { service } = await setup({ unit: "NIGHT" });
  await assert.rejects(() => service.getCalendar(LISTING_ID, "2026-13", 1, NOW), {
    code: "VALIDATION_ERROR",
  });
  await assert.rejects(() => service.getCalendar(LISTING_ID, "2026-12", 9, NOW), {
    code: "VALIDATION_ERROR",
  });
  await assert.rejects(() => service.getSlots(LISTING_ID, "2026-12-21", NOW), {
    code: "NOT_A_SLOT_LISTING",
  });
  await assert.rejects(() => service.getSlots(LISTING_ID, "2026-02-30", NOW), {
    code: "VALIDATION_ERROR",
  });
});

test("slots for an hourly venue list each hour with its status", async () => {
  const { service } = await setup();
  const result = await service.getSlots(LISTING_ID, "2026-12-21", NOW);
  assert.deepEqual(
    result.slots.map((slot) => slot.status),
    ["AVAILABLE", "AVAILABLE", "AVAILABLE"],
  );
  assert.equal(result.slotMinutes, 60);
});

test("long-term listings expose 60-minute visit slots", async () => {
  const { service } = await setup({ type: "LONG_TERM" });
  const calendar = await service.getCalendar(LISTING_ID, "2026-12", 1, NOW);
  assert.equal(calendar.mode, "VISITS");
  assert.equal(calendar.slotMinutes, 60);
});

test("weekly hours can only be changed by the owner and are replaced in one transaction", async () => {
  const days = [{ dayOfWeek: 1, windows: [{ start: 540, end: 1440 }] }];
  const { service, calls } = await setup();
  await service.setWeeklyHours(provider, LISTING_ID, days, NOW);
  assert.equal(calls.transactions, 1);
  const created = calls.created[0] as {
    data: Array<{ dayOfWeek: number; startTime: Date; endTime: Date }>;
  };
  assert.equal(created.data.length, 1);
  assert.equal(
    created.data[0].endTime.getUTCHours() * 60 + created.data[0].endTime.getUTCMinutes(),
    1439,
  ); // midnight stored as 23:59
  const stranger = await setup({ owned: false });
  await assert.rejects(() => stranger.service.setWeeklyHours(provider, LISTING_ID, days, NOW), {
    code: "LISTING_NOT_FOUND",
  });
  await assert.rejects(() => service.setWeeklyHours(customer, LISTING_ID, days, NOW), {
    code: "FORBIDDEN",
  });
});

test("blocking dates over a booking is refused with the count", async () => {
  const input = {
    startAt: new Date("2026-12-24T00:00:00Z"),
    endAt: new Date("2026-12-26T00:00:00Z"),
    reason: null,
  };
  const conflict = await setup({ bookingCount: 2 });
  await assert.rejects(
    () => conflict.service.addBlockedPeriod(provider, LISTING_ID, input, NOW),
    (error: { code?: string; message?: string }) =>
      error.code === "BLOCK_CONFLICTS_BOOKING" && /2 bookings/.test(error.message ?? ""),
  );
  assert.equal(conflict.calls.blockCreates.length, 0);
  const free = await setup();
  const block = await free.service.addBlockedPeriod(provider, LISTING_ID, input, NOW);
  assert.equal(block.id, "block-1");
  const full = await setup({ blockCount: 200 });
  await assert.rejects(() => full.service.addBlockedPeriod(provider, LISTING_ID, input, NOW), {
    code: "TOO_MANY_BLOCKS",
  });
});

test("removing a block that is not the provider's is a 404", async () => {
  await assert.rejects(
    async () =>
      (await setup({ deleteCount: 0 })).service.removeBlockedPeriod(provider, LISTING_ID, "x"),
    { code: "BLOCK_NOT_FOUND" },
  );
  await (await setup({ deleteCount: 1 })).service.removeBlockedPeriod(provider, LISTING_ID, "x");
});

test("only a verified provider can read the agenda and calendar files need a confirmed booking", async () => {
  const { service } = await setup();
  await assert.rejects(() => service.getAgenda(customer, "2026-12"), { code: "FORBIDDEN" });
  await assert.rejects(() => service.getAgenda(provider, "2026-99"), { code: "VALIDATION_ERROR" });
  await assert.rejects(
    () => service.getBookingIcs(customer, "b1000000-0000-4000-8000-0000000000aa", NOW),
    { code: "BOOKING_NOT_FOUND" },
  );
});
