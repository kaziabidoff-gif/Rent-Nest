import test from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { PrismaClient } from "@prisma/client";
import type { MediaStorage } from "../listings/media/r2-storage";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const USER_ID = "c0000000-0000-4000-8000-000000000003";
const ADMIN_ID = "a0000000-0000-4000-8000-000000000001";
const GOOD_KEY = `verification/${USER_ID}/abc.jpg`;

type Profile = {
  id: string;
  userId: string;
  verificationStatus: string;
  verificationNotes: string | null;
  verificationDocumentKey: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  verifiedAt: Date | null;
  hostingTypes: string[];
  bio: string | null;
  city: string | null;
  area: string | null;
};

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "p1",
    userId: USER_ID,
    verificationStatus: "PENDING",
    verificationNotes: null,
    verificationDocumentKey: null,
    submittedAt: null,
    reviewedAt: null,
    verifiedAt: null,
    hostingTypes: [],
    bio: null,
    city: null,
    area: null,
    ...overrides,
  };
}

function setup(initial: Profile | null, options: { uploaded?: boolean } = {}) {
  const state = {
    profile: initial,
    phone: null as string | null,
    notifications: [] as Array<{ userId: string; title: string }>,
  };
  const database = {
    providerProfile: {
      findUnique: async () => state.profile,
      upsert: async ({
        create,
        update,
      }: {
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        state.profile = state.profile
          ? ({ ...state.profile, ...update } as Profile)
          : ({ ...profile(), ...create } as Profile);
        return state.profile;
      },
    },
    user: {
      findUnique: async () => ({ phone: state.phone }),
      update: async ({ data }: { data: { phone: string } }) => {
        state.phone = data.phone;
        return data;
      },
      findMany: async () => [{ id: ADMIN_ID }],
    },
    notification: {
      createMany: async ({ data }: { data: Array<{ userId: string; title: string }> }) => {
        state.notifications.push(...data);
        return { count: data.length };
      },
    },
    $transaction: async (run: (transaction: unknown) => Promise<unknown>) => run(database),
  } as unknown as PrismaClient;
  const storage = {
    isConfigured: () => true,
    createPresignedPutUrl: async (key: string) => `https://upload.test/${key}`,
    headObject: async () =>
      options.uploaded === false ? null : { contentType: "image/jpeg", sizeBytes: 10 },
  } as unknown as MediaStorage;
  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = "clerk-user";
    next();
  };
  return { database, storage, authenticate, state };
}

async function call(env: ReturnType<typeof setup>, method: string, url: string, body?: unknown) {
  const { createHostRouter } = await import("./routes");
  const router = createHostRouter(env.database, env.authenticate, env.storage, async () => USER_ID);
  return new Promise<{
    status: number;
    body: {
      success: boolean;
      data?: Record<string, unknown>;
      error?: { code: string; details?: Array<{ field: string }> };
    };
  }>((resolve, reject) => {
    const req = {
      method,
      url,
      originalUrl: url,
      path: url,
      baseUrl: "",
      headers: {},
      body,
      query: {},
      params: {},
      ip: "127.0.0.1",
      app: {},
    } as unknown as Request;
    let status = 200;
    const res = {
      locals: {} as Record<string, unknown>,
      status(code: number) {
        status = code;
        return this;
      },
      setHeader() {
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

const valid = {
  hostingTypes: ["SPACE", "SKILL"],
  bio: "I host cooking classes in my family kitchen.",
  city: "Dhaka",
  area: "Dhanmondi",
  phone: "01712345678",
  documentKey: GOOD_KEY,
};

test("status is NONE without a profile and for an auto-created profile", async () => {
  assert.equal((await call(setup(null), "GET", "/application")).body.data?.status, "NONE");
  assert.equal((await call(setup(profile()), "GET", "/application")).body.data?.status, "NONE");
});

test("status reflects PENDING, REJECTED (with the note) and VERIFIED", async () => {
  const submittedAt = new Date();
  assert.equal(
    (await call(setup(profile({ submittedAt })), "GET", "/application")).body.data?.status,
    "PENDING",
  );
  const rejected = await call(
    setup(
      profile({ submittedAt, verificationStatus: "REJECTED", verificationNotes: "Photo unclear" }),
    ),
    "GET",
    "/application",
  );
  assert.equal(rejected.body.data?.status, "REJECTED");
  assert.equal(rejected.body.data?.notes, "Photo unclear");
  assert.equal(
    (await call(setup(profile({ verificationStatus: "VERIFIED" })), "GET", "/application")).body
      .data?.status,
    "VERIFIED",
  );
});

test("the application never exposes the document key", async () => {
  const result = await call(
    setup(
      profile({ submittedAt: new Date(), verificationDocumentKey: GOOD_KEY, bio: "x".repeat(30) }),
    ),
    "GET",
    "/application",
  );
  assert.ok(!JSON.stringify(result.body).includes("verification/"));
  assert.equal((result.body.data?.application as { hasDocument: boolean }).hasDocument, true);
});

test("submitting validates every field and reports field names", async () => {
  const result = await call(setup(null), "POST", "/application", {
    hostingTypes: [],
    bio: "short",
    city: "",
    area: "D",
    phone: "123",
    documentKey: `verification/someone-else/x.jpg`,
  });
  assert.equal(result.status, 400);
  const fields = (result.body.error?.details ?? []).map((detail) => detail.field).sort();
  assert.deepEqual(fields, ["area", "bio", "city", "documentKey", "hostingTypes", "phone"]);
});

test("a valid application is saved as PENDING, updates the phone and notifies admins", async () => {
  const env = setup(profile());
  const result = await call(env, "POST", "/application", valid);
  assert.equal(result.status, 201);
  assert.equal(result.body.data?.status, "PENDING");
  assert.equal(env.state.phone, "01712345678");
  assert.ok(env.state.profile?.submittedAt instanceof Date);
  assert.deepEqual(
    env.state.notifications.map((row) => [row.userId, row.title]),
    [[ADMIN_ID, "New host application"]],
  );
});

test("a host application can be submitted without an ID or photo", async () => {
  const { documentKey: _documentKey, ...withoutDocument } = valid;
  const env = setup(null);
  const result = await call(env, "POST", "/application", withoutDocument);
  assert.equal(result.status, 201);
  assert.equal(env.state.profile?.verificationDocumentKey, null);
});

test("duplicate and already-approved submissions are refused with 409", async () => {
  const pending = await call(
    setup(profile({ submittedAt: new Date() })),
    "POST",
    "/application",
    valid,
  );
  assert.equal(pending.status, 409);
  assert.equal(pending.body.error?.code, "APPLICATION_PENDING");
  const verified = await call(
    setup(profile({ verificationStatus: "VERIFIED" })),
    "POST",
    "/application",
    valid,
  );
  assert.equal(verified.body.error?.code, "ALREADY_VERIFIED");
});

test("re-applying after a rejection clears the admin note and goes back to PENDING", async () => {
  const env = setup(
    profile({
      submittedAt: new Date(),
      verificationStatus: "REJECTED",
      verificationNotes: "Photo unclear",
      reviewedAt: new Date(),
    }),
  );
  const result = await call(env, "POST", "/application", valid);
  assert.equal(result.status, 201);
  assert.equal(env.state.profile?.verificationStatus, "PENDING");
  assert.equal(env.state.profile?.verificationNotes, null);
  assert.equal(env.state.profile?.reviewedAt, null);
});

test("re-applying without a new document preserves the existing uploaded document", async () => {
  const { documentKey: _documentKey, ...withoutDocument } = valid;
  const env = setup(
    profile({
      submittedAt: new Date(),
      verificationStatus: "REJECTED",
      verificationDocumentKey: GOOD_KEY,
    }),
  );
  const result = await call(env, "POST", "/application", withoutDocument);
  assert.equal(result.status, 201);
  assert.equal(env.state.profile?.verificationDocumentKey, GOOD_KEY);
});

test("the document must be uploaded before submitting", async () => {
  const result = await call(setup(null, { uploaded: false }), "POST", "/application", valid);
  assert.equal(result.status, 422);
  assert.equal(result.body.error?.code, "DOCUMENT_NOT_UPLOADED");
});

test("document presign issues a key under the caller's private prefix and checks type and size", async () => {
  const env = setup(null);
  const ok = await call(env, "POST", "/application/document/presign", {
    contentType: "application/pdf",
    sizeBytes: 1000,
  });
  assert.equal(ok.status, 200);
  assert.ok(String(ok.body.data?.storageKey).startsWith(`verification/${USER_ID}/`));
  assert.equal(
    (
      await call(env, "POST", "/application/document/presign", {
        contentType: "video/mp4",
        sizeBytes: 1000,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call(env, "POST", "/application/document/presign", {
        contentType: "image/png",
        sizeBytes: 6 * 1024 * 1024,
      })
    ).status,
    400,
  );
});
