// Feature 4: Notifications, Calendar & Reminders (Maisha)
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express, { type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import { isMissingTable } from "./feature4-notifications.errors";
import {
  createResendMailer,
  formatReminderEmail,
  readSender,
  toEmailError,
  type Mailer,
  type OutgoingEmail,
} from "./feature4-notifications.resend";
import { isEmail, parseCreateReminder, parseInstant } from "./feature4-notifications.validation";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const NOW = new Date("2026-12-19T06:00:00.000Z");
const ME = { id: "user-1", email: "me@example.com", firstName: "Mina" };
const OTHER = { id: "user-2", email: "other@example.com", firstName: "Omar" };
const valid = { title: "Visit the flat", type: "VISIT", remindAt: "2026-12-20T09:00:00+06:00" };

const fieldsOf = (body: unknown) => {
  try {
    parseCreateReminder(body, ME.email, NOW);
    return [];
  } catch (error) {
    return (error as { details: Array<{ field: string }> }).details.map(({ field }) => field);
  }
};

// ---------- Validation ----------

test("dates need a real calendar day and a time zone", () => {
  assert.equal(
    parseInstant("2026-12-20T09:00:00+06:00")?.toISOString(),
    "2026-12-20T03:00:00.000Z",
  );
  assert.equal(parseInstant("2026-12-20T09:00Z")?.toISOString(), "2026-12-20T09:00:00.000Z");
  for (const bad of [
    "2026-12-20T09:00:00",
    "2026-02-30T09:00:00Z",
    "2026-12-20",
    "tomorrow",
    "2026-12-20T25:00:00Z",
    1766200000000,
    null,
  ])
    assert.equal(parseInstant(bad), null, String(bad));
});

test("a valid reminder is cleaned up and defaults are applied", () => {
  assert.deepEqual(
    parseCreateReminder(
      { ...valid, title: "  Pay\r\nBcc: x@y.z  rent ", type: undefined, notes: "  " },
      ME.email,
      NOW,
    ),
    {
      type: "CUSTOM",
      title: "Pay Bcc: x@y.z rent",
      notes: null,
      remindAt: new Date("2026-12-20T03:00:00.000Z"),
      emailEnabled: false,
    },
  );
});

test("every invalid field is reported", () => {
  assert.deepEqual(fieldsOf(null), ["title", "remindAt"]);
  assert.deepEqual(
    fieldsOf({
      ...valid,
      type: "PARTY",
      title: "x".repeat(121),
      notes: "n".repeat(501),
      emailEnabled: "yes",
    }),
    ["type", "title", "notes", "emailEnabled"],
  );
  assert.deepEqual(fieldsOf({ ...valid, remindAt: "2026-12-19T05:59:00Z" }), ["remindAt"]);
  assert.deepEqual(fieldsOf({ ...valid, remindAt: "2028-01-01T00:00:00Z" }), ["remindAt"]);
});

test("emails must be well formed and can only be the user's own", () => {
  for (const good of ["a@b.co", "first.last+tag@mail.example.com"]) assert.ok(isEmail(good), good);
  for (const bad of ["a@b", "a b@c.com", "a@b..com", "<a@b.com>", "a@b.com,c@d.com", "", null])
    assert.ok(!isEmail(bad), String(bad));
  assert.deepEqual(fieldsOf({ ...valid, email: "not-an-email" }), ["email"]);
  assert.deepEqual(fieldsOf({ ...valid, email: OTHER.email }), ["email"]);
  assert.deepEqual(fieldsOf({ ...valid, email: "ME@example.com" }), []);
});

// ---------- Email formatting and Resend errors ----------

test("reminder emails show Bangladesh time and escape user text", () => {
  const reminder = {
    title: "<script>alert(1)</script>",
    notes: 'Bring ID & "photo"\nFloor 3',
    remindAt: new Date("2026-12-20T03:00:00.000Z"),
    type: "VISIT" as const,
  };
  const email = formatReminderEmail(reminder, "due", "Mina <b>");
  assert.equal(email.subject, "Reminder: <script>alert(1)</script>");
  assert.ok(!email.html.includes("<script>") && !email.html.includes("<b>"));
  assert.ok(
    email.html.includes("&#60;script&#62;") && email.html.includes("&#34;photo&#34;<br>Floor 3"),
  );
  assert.match(email.text, /Property visit: <script>/);
  assert.match(email.text, /When: Sunday,? 20 December 2026.*9:00.am \(Bangladesh time\)/i);
  assert.match(formatReminderEmail(reminder, "test").subject, /^Test reminder: /);
  assert.match(formatReminderEmail(reminder, "created").subject, /^Reminder set: /);
});

test("the sender defaults to Resend's test address and rejects unusable values", () => {
  assert.equal(readSender({}), "Rent & Nest <onboarding@resend.dev>");
  assert.equal(
    readSender({ RESEND_FROM_EMAIL: "Nest <hi@rent.example>" }),
    "Nest <hi@rent.example>",
  );
  assert.equal(readSender({ RESEND_FROM_EMAIL: "nonsense" }), null);
});

test("a missing key gives a clear error instead of a crash, and Resend failures are mapped safely", async () => {
  const mailer = createResendMailer({});
  assert.equal(mailer.configured(), false);
  await assert.rejects(mailer.send({ to: ME.email, subject: "s", html: "h", text: "t" }), {
    status: 503,
    code: "EMAIL_NOT_CONFIGURED",
  });
  assert.equal(createResendMailer({ RESEND_API_KEY: "re_x" }).configured(), true);
  assert.equal(
    toEmailError({ name: "validation_error", statusCode: 401 }).code,
    "EMAIL_KEY_INVALID",
  );
  assert.equal(
    toEmailError({ name: "validation_error", statusCode: 403 }).code,
    "EMAIL_RECIPIENT_NOT_ALLOWED",
  );
  assert.equal(
    toEmailError({ name: "daily_quota_exceeded", statusCode: 429 }).code,
    "EMAIL_LIMIT_REACHED",
  );
  assert.equal(toEmailError({}).code, "EMAIL_SEND_FAILED");
});

// ---------- Rent dates ----------

test("the next rent date follows the lease and short months", async () => {
  const { nextRentDue } = await import("./feature4-notifications.service");
  const lease = (rentDueDay: number, start = "2026-01-01", end: string | null = null) => ({
    rentDueDay,
    startDate: new Date(start),
    endDate: end ? new Date(end) : null,
  });
  assert.equal(nextRentDue(lease(19), NOW), "2026-12-19", "due today still counts");
  assert.equal(nextRentDue(lease(5), NOW), "2027-01-05");
  assert.equal(nextRentDue(lease(31), new Date("2027-02-10T00:00:00Z")), "2027-02-28");
  assert.equal(
    nextRentDue(lease(5, "2027-03-10"), NOW),
    "2027-04-05",
    "waits for the lease to start",
  );
  assert.equal(
    nextRentDue(lease(5, "2026-01-01", "2026-12-31"), NOW),
    null,
    "stops when the lease ends",
  );
  assert.equal(
    nextRentDue(lease(20), new Date("2026-12-19T18:30:00Z")),
    "2026-12-20",
    "uses the Dhaka date",
  );
});

// ---------- Service with an in-memory database ----------

type Row = {
  id: string;
  userId: string;
  reminderType: string;
  title: string;
  notes: string | null;
  remindAt: Date;
  emailEnabled: boolean;
  notifiedAt: Date | null;
  emailedAt: Date | null;
  emailAttempts: number;
  createdAt: Date;
};

function matches(row: Record<string, unknown>, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([key, expected]) => {
    const value = row[key];
    if (expected && typeof expected === "object" && !(expected instanceof Date)) {
      return Object.entries(expected).every(([op, limit]) => {
        const [a, b] = [Number(value), Number(limit)];
        return op === "gt"
          ? a > b
          : op === "gte"
            ? a >= b
            : op === "lte"
              ? a <= b
              : op === "lt"
                ? a < b
                : op === "in"
                  ? (limit as unknown[]).includes(value)
                  : false;
      });
    }
    return value === expected;
  });
}

function setup({
  send,
  configured = true,
}: { send?: (email: OutgoingEmail) => Promise<{ id: string }>; configured?: boolean } = {}) {
  const rows: Row[] = [];
  const notifications: Array<{
    id: string;
    userId: string;
    isRead: boolean;
    title: string;
    notificationType: string;
  }> = [];
  const sent: OutgoingEmail[] = [];
  let now = NOW;
  let nextId = 1;
  const uuid = () => `e0000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
  type Args = { where?: Record<string, unknown>; data?: Record<string, unknown> };
  const db = {
    reminder: {
      findMany: async ({ where }: Args) =>
        rows.filter((row) => matches(row, where)).map((row) => ({ ...row })),
      findFirst: async ({ where }: Args) => rows.find((row) => matches(row, where)) ?? null,
      count: async ({ where }: Args) => rows.filter((row) => matches(row, where)).length,
      create: async ({ data }: Args) => {
        const row = {
          id: uuid(),
          notifiedAt: null,
          emailedAt: null,
          emailAttempts: 0,
          createdAt: now,
          ...data,
        } as Row;
        rows.push(row);
        return { ...row };
      },
      updateMany: async ({ where, data }: Args) => {
        const hit = rows.filter((row) => matches(row, where));
        const { emailAttempts, ...rest } = data as { emailAttempts?: { increment: number } };
        for (const row of hit)
          Object.assign(
            row,
            rest,
            emailAttempts ? { emailAttempts: row.emailAttempts + emailAttempts.increment } : {},
          );
        return { count: hit.length };
      },
      deleteMany: async ({ where }: Args) => {
        const hit = rows.filter((row) => matches(row, where));
        for (const row of hit) rows.splice(rows.indexOf(row), 1);
        return { count: hit.length };
      },
    },
    notification: {
      create: async ({ data }: Args) => {
        notifications.push({
          id: uuid(),
          isRead: false,
          ...data,
        } as (typeof notifications)[number]);
      },
      findMany: async ({ where }: Args) => notifications.filter((row) => matches(row, where)),
      count: async ({ where }: Args) => notifications.filter((row) => matches(row, where)).length,
      updateMany: async ({ where, data }: Args) => {
        const hit = notifications.filter((row) => matches(row, where));
        for (const row of hit) Object.assign(row, data);
        return { count: hit.length };
      },
    },
    user: { findMany: async () => [ME, OTHER].map((user) => ({ ...user, isActive: true })) },
    propertyVisit: {
      findMany: async () => [
        {
          id: "v1",
          customerId: ME.id,
          scheduledAt: new Date("2026-12-22T04:00:00Z"),
          status: "APPROVED",
          inquiry: { listing: { title: "Mirpur flat" } },
        },
      ],
    },
    booking: {
      findMany: async () => [
        {
          id: "b1",
          customerId: "someone",
          startAt: new Date("2026-12-21T04:00:00Z"),
          status: "CONFIRMED",
          listing: { title: "Banani hall" },
        },
      ],
    },
    rentalAgreement: {
      findMany: async () => [
        {
          id: "a1",
          startDate: new Date("2026-01-01"),
          endDate: null,
          rentDueDay: 5,
          monthlyRent: { toString: () => "15000" },
          currency: "BDT",
          listing: { title: "Uttara home" },
        },
      ],
    },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
  } as unknown as PrismaClient;
  const mailer: Mailer = {
    configured: () => configured,
    send: async (email) => {
      sent.push(email);
      return send ? send(email) : { id: "email-1" };
    },
  };
  const create = async () =>
    (await import("./feature4-notifications.service")).createFeature4Service({
      db,
      mailer,
      clock: () => now,
    });
  return {
    rows,
    notifications,
    sent,
    create,
    setNow: (value: string) => {
      now = new Date(value);
    },
  };
}

test("creating a reminder emails only when the toggle is on, and only the account owner", async () => {
  const { sent, create } = setup();
  const service = await create();
  assert.deepEqual((await service.createReminder(ME, valid)).email, { status: "off" });
  assert.equal(sent.length, 0);
  assert.deepEqual((await service.createReminder(ME, { ...valid, emailEnabled: true })).email, {
    status: "sent",
  });
  assert.equal(sent[0]!.to, ME.email);
  assert.equal(sent[0]!.subject, "Reminder set: Visit the flat");
});

test("a failed email still keeps the reminder", async () => {
  const { rows, create } = setup({
    send: async () => {
      throw toEmailError({ statusCode: 403 });
    },
  });
  const { email } = await (await create()).createReminder(ME, { ...valid, emailEnabled: true });
  assert.equal(email.status, "failed");
  assert.equal(email.code, "EMAIL_RECIPIENT_NOT_ALLOWED");
  assert.equal(rows.length, 1);
});

test("the schedule merges visits, bookings and rent dates in order", async () => {
  const { create } = setup({ configured: false });
  const data = await (await create()).listReminders(ME);
  assert.deepEqual(
    data.upcoming.map(({ type, title, viewer, allDay }) => [type, title, viewer, allDay]),
    [
      ["BOOKING", "Banani hall", "host", false],
      ["VISIT", "Mirpur flat", "customer", false],
      ["RENT_DUE", "Uttara home", "customer", true],
    ],
  );
  assert.equal(data.upcoming[2]!.at.toISOString(), "2027-01-04T18:00:00.000Z");
  assert.deepEqual(data.email, { address: ME.email, configured: false });
});

test("users cannot see, delete or email another user's reminder", async () => {
  const { rows, create } = setup();
  const service = await create();
  const { reminder } = await service.createReminder(ME, valid);
  assert.equal((await service.listReminders(OTHER)).reminders.length, 0);
  await assert.rejects(service.deleteReminder(OTHER, reminder.id), { code: "REMINDER_NOT_FOUND" });
  await assert.rejects(service.sendTestEmail(OTHER, reminder.id), { code: "REMINDER_NOT_FOUND" });
  await assert.rejects(service.deleteReminder(ME, "not-a-uuid"), { code: "REMINDER_NOT_FOUND" });
  assert.equal(rows.length, 1);
  assert.deepEqual(await service.sendTestEmail(ME, reminder.id), {
    reminderId: reminder.id,
    sent: true,
    emailId: "email-1",
  });
  assert.deepEqual(await service.deleteReminder(ME, reminder.id), {
    id: reminder.id,
    deleted: true,
  });
  assert.equal(rows.length, 0);
});

test("a due reminder alerts and emails exactly once, even with two servers", async () => {
  const { notifications, sent, create, setNow } = setup();
  const [first, second] = [await create(), await create()];
  await first.createReminder(ME, { ...valid, emailEnabled: true });
  assert.deepEqual(await first.processDueReminders(), { notified: 0, emailed: 0 });
  setNow("2026-12-20T03:00:30Z");
  await Promise.all([first.processDueReminders(), second.processDueReminders()]);
  await first.processDueReminders();
  assert.deepEqual(
    notifications.map(({ title, notificationType }) => [title, notificationType]),
    [["Reminder: Visit the flat", "REMINDER"]],
  );
  assert.deepEqual(
    sent.map(({ subject }) => subject),
    ["Reminder set: Visit the flat", "Reminder: Visit the flat"],
  );
});

test("a failing due email is retried three times, then given up", async () => {
  const { rows, notifications, sent, create, setNow } = setup({
    send: async () => {
      throw new Error("down");
    },
  });
  const service = await create();
  await service.createReminder(ME, { ...valid, emailEnabled: true });
  sent.length = 0;
  setNow("2026-12-20T03:00:30Z");
  for (let run = 0; run < 5; run += 1) await service.processDueReminders();
  assert.equal(sent.length, 3);
  assert.equal(rows[0]!.emailAttempts, 3);
  assert.equal(notifications.length, 1);
});

test("without a key, or a day late, only the in-app alert is created", async () => {
  for (const [configured, time] of [
    [false, "2026-12-20T03:00:30Z"],
    [true, "2026-12-22T03:00:30Z"],
  ] as const) {
    const { notifications, sent, create, setNow } = setup({ configured });
    const service = await create();
    await service.createReminder(ME, { ...valid, emailEnabled: true });
    sent.length = 0;
    setNow(time);
    assert.deepEqual(await service.processDueReminders(), { notified: 1, emailed: 0 });
    assert.equal(notifications.length, 1);
    assert.equal(sent.length, 0);
  }
});

// ---------- HTTP ----------

async function request(
  serviceOverride: object | undefined,
  run: (
    call: (
      method: string,
      path: string,
      body?: unknown,
      signedIn?: boolean,
    ) => Promise<{ status: number; body: any }>,
  ) => Promise<void>,
  emailsPerMinute = 5,
) {
  const { createFeature4Router } = await import("./feature4-notifications.routes");
  const service = (serviceOverride ?? (await setup().create())) as Awaited<
    ReturnType<ReturnType<typeof setup>["create"]>
  >;
  const authenticate: RequestHandler = (req, res, next) => {
    if (!req.headers.authorization) {
      res.status(401).json({ success: false, error: { code: "UNAUTHENTICATED" } });
      return;
    }
    res.locals.clerkUserId = "clerk-1";
    next();
  };
  const app = express()
    .use(express.json())
    .use(
      "/api",
      createFeature4Router({ service, authenticate, resolveUser: async () => ME, emailsPerMinute }),
    );
  app.get("/api/public", (_req, res) => {
    res.json({ success: true });
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  try {
    await run(async (method, path, body, signedIn = true) => {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(signedIn ? { Authorization: "Bearer t" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status, body: await response.json() };
    });
  } finally {
    server.close();
  }
}

test("all seven endpoints need a session, and other /api routes stay public", async () => {
  await request(undefined, async (call) => {
    const id = "e0000000-0000-4000-8000-000000000001";
    for (const [method, path] of [
      ["GET", "/notifications"],
      ["POST", "/notifications/read-all"],
      ["PATCH", `/notifications/${id}/read`],
      ["GET", "/reminders"],
      ["POST", "/reminders"],
      ["DELETE", `/reminders/${id}`],
      ["POST", `/reminders/${id}/send-email`],
    ] as const) {
      assert.equal((await call(method, path, undefined, false)).status, 401, `${method} ${path}`);
    }
    assert.equal((await call("GET", "/public", undefined, false)).status, 200);
  });
});

test("the HTTP flow creates, lists, emails and deletes a reminder", async () => {
  await request(undefined, async (call) => {
    const tomorrow = new Date(NOW.getTime() + 86_400_000).toISOString();
    const invalid = await call("POST", "/reminders", { title: "" });
    assert.deepEqual([invalid.status, invalid.body.error.code], [400, "VALIDATION_ERROR"]);
    const created = await call("POST", "/reminders", {
      title: "Pay rent",
      type: "RENT_DUE",
      remindAt: tomorrow,
    });
    assert.equal(created.status, 201);
    const { id } = created.body.data.reminder;
    assert.equal((await call("GET", "/reminders")).body.data.reminders[0].id, id);
    assert.equal((await call("POST", `/reminders/${id}/send-email`)).body.data.sent, true);
    assert.equal((await call("DELETE", `/reminders/${id}`)).status, 200);
    assert.equal((await call("DELETE", `/reminders/${id}`)).status, 404);
    assert.equal((await call("PATCH", "/notifications/nope/read")).status, 404);
    assert.deepEqual((await call("GET", "/notifications")).body.data, {
      notifications: [],
      unread: 0,
    });
    assert.deepEqual((await call("POST", "/notifications/read-all")).body.data, { updated: 0 });
  });
});

test("test emails are rate limited, and a missing table is explained", async () => {
  await request(
    undefined,
    async (call) => {
      await call("POST", "/reminders/nope/send-email");
      assert.equal((await call("POST", "/reminders/nope/send-email")).status, 429);
    },
    1,
  );
  const missing = Object.assign(new Error("table does not exist"), { code: "P2021" });
  assert.ok(isMissingTable(missing));
  await request(
    {
      listReminders: async () => {
        throw missing;
      },
    },
    async (call) => {
      const { status, body } = await call("GET", "/reminders");
      assert.deepEqual([status, body.error.code], [503, "REMINDERS_NOT_READY"]);
    },
  );
});
