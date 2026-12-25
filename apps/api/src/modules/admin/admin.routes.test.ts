import test from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const ADMIN_ID = "a0000000-0000-4000-8000-000000000001";
const OTHER_ADMIN_ID = "a0000000-0000-4000-8000-000000000002";
const CUSTOMER_ID = "c0000000-0000-4000-8000-000000000003";
const LISTING_ID = "b0000000-0000-4000-8000-000000000004";
const PROVIDER_ID = "d0000000-0000-4000-8000-000000000005";

type UserRow = {
  id: string;
  clerkUserId: string;
  isActive: boolean;
  roles: Array<{ role: string }>;
};

function setup(
  options: { callerRoles?: string[]; callerActive?: boolean; otherAdmin?: boolean } = {},
) {
  const users: UserRow[] = [
    {
      id: ADMIN_ID,
      clerkUserId: "clerk-admin",
      isActive: options.callerActive ?? true,
      roles: (options.callerRoles ?? ["CUSTOMER", "ADMIN"]).map((role) => ({ role })),
    },
    {
      id: CUSTOMER_ID,
      clerkUserId: "clerk-customer",
      isActive: true,
      roles: [{ role: "CUSTOMER" }],
    },
  ];
  if (options.otherAdmin)
    users.push({
      id: OTHER_ADMIN_ID,
      clerkUserId: "clerk-admin-2",
      isActive: true,
      roles: [{ role: "CUSTOMER" }, { role: "ADMIN" }],
    });
  const listing = {
    id: LISTING_ID,
    title: "Lake view flat",
    status: "PENDING_REVIEW",
    publishedAt: null as Date | null,
    archivedAt: null,
    provider: { userId: CUSTOMER_ID },
  };
  const provider = {
    id: PROVIDER_ID,
    userId: CUSTOMER_ID,
    verificationStatus: "PENDING",
    verificationNotes: null,
    verifiedAt: null,
    verificationDocumentKey: "secret-key",
  };
  const log = {
    audit: [] as Array<Record<string, unknown>>,
    failAudit: false,
    moderation: [] as unknown[],
    notifications: [] as Array<{ userId: string; title: string }>,
    roleAdds: [] as unknown[],
    listingUpdates: [] as unknown[],
  };

  const summary = (user: UserRow) => ({
    id: user.id,
    email: `${user.id}@test`,
    firstName: "T",
    lastName: null,
    phone: null,
    profileImageUrl: null,
    isActive: user.isActive,
    createdAt: new Date(),
    roles: user.roles,
    providerProfile: null,
  });
  const isAdmin = (user: UserRow) => user.roles.some(({ role }) => role === "ADMIN");

  const database = {
    user: {
      findUnique: async ({ where }: { where: { clerkUserId?: string; id?: string } }) =>
        users.find((user) => user.clerkUserId === where.clerkUserId || user.id === where.id) ??
        null,
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) =>
        summary(users.find((user) => user.id === where.id)!),
      count: async ({ where }: { where?: { isActive?: boolean; roles?: unknown } } = {}) =>
        users.filter(
          (user) =>
            (where?.isActive === undefined || user.isActive === where.isActive) &&
            (!where?.roles || isAdmin(user)),
        ).length,
      update: async ({ where, data }: { where: { id: string }; data: { isActive?: boolean } }) => {
        const user = users.find((row) => row.id === where.id)!;
        if (data.isActive !== undefined) user.isActive = data.isActive;
        return summary(user);
      },
      findMany: async () => users.filter((user) => user.isActive).map(({ id }) => ({ id })),
    },
    userRoleAssignment: {
      deleteMany: async ({ where }: { where: { userId: string; role: { in: string[] } } }) => {
        const user = users.find((row) => row.id === where.userId)!;
        user.roles = user.roles.filter(({ role }) => !where.role.in.includes(role));
        return { count: 1 };
      },
      createMany: async ({ data }: { data: Array<{ userId: string; role: string }> }) => {
        log.roleAdds.push(...data);
        for (const row of data)
          users.find((user) => user.id === row.userId)?.roles.push({ role: row.role });
        return { count: data.length };
      },
    },
    listing: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === LISTING_ID ? listing : null,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        log.listingUpdates.push(data);
        return { ...listing, ...data };
      },
    },
    providerProfile: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === PROVIDER_ID ? provider : null,
      update: async ({ data }: { data: Record<string, unknown> }) => ({
        ...provider,
        ...data,
        user: { id: CUSTOMER_ID, email: "host@test" },
        _count: { listings: 0 },
      }),
    },
    adminAuditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (log.failAudit) throw new Error("audit write failed");
        log.audit.push(data);
        return data;
      },
      count: async () => log.audit.length,
      findMany: async () => log.audit,
    },
    moderationRecord: {
      create: async ({ data }: { data: unknown }) => {
        log.moderation.push(data);
        return { id: "record-1", ...(data as object) };
      },
    },
    notification: {
      create: async ({ data }: { data: { userId: string; title: string } }) => {
        log.notifications.push(data);
        return data;
      },
      createMany: async ({ data }: { data: unknown[] }) => ({ count: data.length }),
    },
    $transaction: async (run: (transaction: unknown) => Promise<unknown>) => run(database),
  } as unknown as PrismaClient & { $transaction: unknown };

  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = "clerk-admin";
    next();
  };
  return { database, authenticate, users, listing, log };
}

async function call(env: ReturnType<typeof setup>, method: string, url: string, body?: unknown) {
  const { createAdminRouter } = await import("./admin.routes");
  const router = createAdminRouter(env.database, env.authenticate);
  return new Promise<{
    status: number;
    body: {
      success: boolean;
      data?: Record<string, unknown>;
      error?: { code: string; details?: unknown };
    };
  }>((resolve, reject) => {
    const [path, search = ""] = url.split("?");
    const req = {
      method,
      url,
      originalUrl: url,
      path,
      baseUrl: "",
      headers: {},
      body,
      query: Object.fromEntries(new URLSearchParams(search)),
      params: {},
      app: {},
    } as unknown as Request;
    let status = 200;
    const res = {
      locals: {} as Record<string, unknown>,
      status(code: number) {
        status = code;
        return this;
      },
      json(payload: never) {
        resolve({ status, body: payload });
        return this;
      },
    } as unknown as Response;
    (router as unknown as (rq: Request, rs: Response, next: NextFunction) => void)(req, res, ((
      error?: unknown,
    ) =>
      error ? reject(error) : resolve({ status: 404, body: { success: false } })) as NextFunction);
  });
}

test("non-admins and inactive admins are refused", async () => {
  for (const env of [
    setup({ callerRoles: ["CUSTOMER", "PROVIDER"] }),
    setup({ callerActive: false }),
  ]) {
    const result = await call(env, "GET", "/moderation");
    assert.equal(result.status, 403);
    assert.equal(result.body.error?.code, "ADMIN_REQUIRED");
  }
});

test("an admin cannot deactivate themself or remove their own admin role", async () => {
  const env = setup({ otherAdmin: true });
  const deactivate = await call(env, "PATCH", `/users/${ADMIN_ID}`, { isActive: false });
  assert.equal(deactivate.body.error?.code, "CANNOT_DEACTIVATE_SELF");
  const demote = await call(env, "PUT", `/users/${ADMIN_ID}/roles`, { roles: ["CUSTOMER"] });
  assert.equal(demote.body.error?.code, "CANNOT_REMOVE_OWN_ADMIN");
});

test("an admin can remove another admin's role and deactivate them", async () => {
  const env = setup({ otherAdmin: true });
  const demote = await call(env, "PUT", `/users/${OTHER_ADMIN_ID}/roles`, { roles: ["CUSTOMER"] });
  assert.equal(demote.status, 200);
  assert.deepEqual(
    env.users[2]!.roles.map(({ role }) => role),
    ["CUSTOMER"],
  );
  const deactivate = await call(env, "PATCH", `/users/${OTHER_ADMIN_ID}`, { isActive: false });
  assert.equal(deactivate.status, 200);
  assert.equal(env.users[2]!.isActive, false);
  assert.equal(
    env.log.notifications.length,
    2,
    "role change and deactivation each notify the user",
  );
});

test("granting roles keeps CUSTOMER and notifies the user", async () => {
  const env = setup();
  const result = await call(env, "PUT", `/users/${CUSTOMER_ID}/roles`, { roles: ["ADMIN"] });
  assert.equal(result.status, 200);
  assert.deepEqual(env.users[1]!.roles.map(({ role }) => role).sort(), ["ADMIN", "CUSTOMER"]);
  assert.equal(env.log.notifications.at(-1)?.userId, CUSTOMER_ID);
});

test("approving a listing publishes it and records the decision", async () => {
  const env = setup();
  const result = await call(env, "POST", `/listings/${LISTING_ID}/decision`, {
    decision: "APPROVED",
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.data?.status, "PUBLISHED");
  assert.equal((env.log.listingUpdates[0] as { status: string }).status, "PUBLISHED");
  assert.ok((env.log.listingUpdates[0] as { publishedAt: Date }).publishedAt instanceof Date);
  assert.deepEqual(env.log.moderation[0], {
    listingId: LISTING_ID,
    adminId: ADMIN_ID,
    decision: "APPROVED",
    reason: null,
  });
  assert.equal(env.log.notifications[0]?.userId, CUSTOMER_ID);
});

test("rejecting or flagging a listing needs a reason", async () => {
  const env = setup();
  for (const decision of ["REJECTED", "FLAGGED"]) {
    const result = await call(env, "POST", `/listings/${LISTING_ID}/decision`, { decision });
    assert.equal(result.status, 400);
    assert.equal(result.body.error?.code, "VALIDATION_ERROR");
  }
  assert.equal(env.log.moderation.length, 0);
  const flagged = await call(env, "POST", `/listings/${LISTING_ID}/decision`, {
    decision: "FLAGGED",
    reason: "Photos do not match the address.",
  });
  assert.equal(flagged.body.data?.status, "PENDING_REVIEW");
});

test("unknown listings and malformed IDs return 404", async () => {
  const env = setup();
  const missing = await call(
    env,
    "POST",
    "/listings/b0000000-0000-4000-8000-00000000ffff/decision",
    { decision: "APPROVED" },
  );
  assert.equal(missing.status, 404);
  const malformed = await call(env, "GET", "/users/not-a-uuid");
  assert.equal(malformed.status, 404);
});

test("verifying a provider grants the PROVIDER role and hides the document key", async () => {
  const env = setup();
  const result = await call(env, "PATCH", `/providers/${PROVIDER_ID}`, { status: "VERIFIED" });
  assert.equal(result.status, 200);
  assert.deepEqual(env.log.roleAdds, [{ userId: CUSTOMER_ID, role: "PROVIDER" }]);
  assert.equal("verificationDocumentKey" in (result.body.data ?? {}), false);
  const rejected = await call(env, "PATCH", `/providers/${PROVIDER_ID}`, { status: "REJECTED" });
  assert.equal(rejected.status, 400, "rejection needs notes");
});

test("notifications need a title, message and recipients", async () => {
  const env = setup();
  const invalid = await call(env, "POST", "/notifications", { title: "Hi" });
  assert.equal(invalid.status, 400);
  const both = await call(env, "POST", "/notifications", {
    title: "Hi",
    message: "Hello",
    audience: "ALL",
    userIds: [CUSTOMER_ID],
  });
  assert.equal(both.status, 400);
  const sent = await call(env, "POST", "/notifications", {
    title: "Maintenance",
    message: "Back at 9 pm.",
    audience: "ALL",
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.data?.sent, 2);
});

test("every admin write records exactly one audit row with the right action", async () => {
  const env = setup({ otherAdmin: true });
  await call(env, "PATCH", `/users/${CUSTOMER_ID}`, { firstName: "Nadia" });
  await call(env, "PATCH", `/users/${OTHER_ADMIN_ID}`, { isActive: false });
  await call(env, "PATCH", `/users/${OTHER_ADMIN_ID}`, { isActive: true });
  await call(env, "PUT", `/users/${CUSTOMER_ID}/roles`, { roles: ["PROVIDER"] });
  await call(env, "PATCH", `/providers/${PROVIDER_ID}`, { status: "VERIFIED" });
  await call(env, "PATCH", `/providers/${PROVIDER_ID}`, {
    status: "REJECTED",
    notes: "Photo is unclear",
  });
  await call(env, "PATCH", `/providers/${PROVIDER_ID}`, { status: "PENDING" });
  await call(env, "POST", `/listings/${LISTING_ID}/decision`, { decision: "APPROVED" });
  await call(env, "POST", `/listings/${LISTING_ID}/decision`, {
    decision: "REJECTED",
    reason: "Blurry",
  });
  await call(env, "POST", `/listings/${LISTING_ID}/decision`, {
    decision: "FLAGGED",
    reason: "Check price",
  });
  await call(env, "POST", "/notifications", {
    title: "Hello",
    message: "Welcome",
    audience: "ALL",
  });
  assert.deepEqual(
    env.log.audit.map((row) => row.action),
    [
      "USER_UPDATED",
      "USER_DEACTIVATED",
      "USER_ACTIVATED",
      "USER_ROLES_CHANGED",
      "HOST_APPROVED",
      "HOST_REJECTED",
      "HOST_RESET_PENDING",
      "LISTING_APPROVED",
      "LISTING_REJECTED",
      "LISTING_FLAGGED",
      "NOTIFICATION_SENT",
    ],
  );
  assert.ok(env.log.audit.every((row) => row.adminId === ADMIN_ID));
  assert.deepEqual(env.log.audit[0]?.metadata, { firstName: { from: null, to: "Nadia" } });
});

test("audit rows never carry document keys", async () => {
  const env = setup();
  await call(env, "PATCH", `/providers/${PROVIDER_ID}`, { status: "VERIFIED" });
  assert.ok(!JSON.stringify(env.log.audit).includes("secret-key"));
});

test("a refused action writes no audit row, and a failed audit write fails the action", async () => {
  const env = setup({ otherAdmin: true });
  const refused = await call(env, "PATCH", `/users/${ADMIN_ID}`, { isActive: false });
  assert.equal(refused.status, 409);
  assert.equal(env.log.audit.length, 0);
  env.log.failAudit = true;
  const failed = await call(env, "POST", `/listings/${LISTING_ID}/decision`, {
    decision: "APPROVED",
  });
  assert.equal(
    failed.status,
    500,
    "the surrounding transaction must roll back when the audit row cannot be written",
  );
});

test("the audit endpoint is admin-only, validates filters and is read-only", async () => {
  const denied = await call(setup({ callerRoles: ["CUSTOMER"] }), "GET", "/audit");
  assert.equal(denied.body.error?.code, "ADMIN_REQUIRED");
  const env = setup();
  const bad = await call(env, "GET", "/audit?action=NOPE");
  assert.equal(bad.status, 400);
  const ok = await call(env, "GET", "/audit?action=HOST_APPROVED&from=2026-12-01&to=2026-12-31");
  assert.equal(ok.status, 200);
  for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
    const result = await call(env, method, "/audit", {});
    assert.notEqual(result.status, 200, `${method} /audit must not exist`);
  }
});
