import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import {
  validateMediaUpload,
  sanitizeFileName,
  createR2Storage,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  type MediaStorage,
} from "./media.storage";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const LISTING_ID = "11111111-1111-4111-8111-111111111111";
const PUBLIC_BASE = "https://pub-test.r2.dev";
const provider = { id: "provider-1", verificationStatus: "VERIFIED" };

type MediaRow = {
  id: string;
  listingId: string;
  storageKey: string;
  fileUrl: string | null;
  mediaType: "IMAGE" | "VIDEO";
  isPrimary: boolean;
  displayOrder: number;
  createdAt: Date;
};
type Options = {
  status?: string;
  providerId?: string;
  roles?: string[];
  media?: MediaRow[];
  configured?: boolean;
  privateBucket?: boolean;
  stored?: { contentType: string; sizeBytes: number } | null;
};

let counter = 0;
function mediaId(n: number) {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}
function row(n: number, overrides: Partial<MediaRow> = {}): MediaRow {
  return {
    id: mediaId(n),
    listingId: LISTING_ID,
    storageKey: `listings/${LISTING_ID}/key-${n}`,
    fileUrl: `${PUBLIC_BASE}/key-${n}`,
    mediaType: "IMAGE",
    isPrimary: false,
    displayOrder: n,
    createdAt: new Date(2026, 0, 1, 0, 0, n),
    ...overrides,
  };
}

function setup(options: Options = {}) {
  const media: MediaRow[] = (options.media ?? []).map((item) => ({ ...item }));
  const deletedObjects: string[] = [];
  const presigned: Array<{ key: string; contentType: string; size: number }> = [];
  const storage: MediaStorage = {
    putObject: async () => {},
    isConfigured: () => options.configured ?? true,
    publicUrlFor: (key) => (options.privateBucket ? null : `${PUBLIC_BASE}/${key}`),
    createPresignedDownloadUrl: async (key, expires = 3600) =>
      `https://private.test/${key}?signed-get=${expires}`,
    createPresignedPutUrl: async (key, contentType, size) => {
      presigned.push({ key, contentType, size });
      return `https://r2.test/upload/${key}?signed`;
    },
    headObject: async () =>
      options.stored === undefined
        ? { contentType: "image/jpeg", sizeBytes: 1024 }
        : options.stored,
    deleteObject: async (key) => {
      deletedObjects.push(key);
    },
  };
  const sorted = () =>
    [...media]
      .filter((item) => item.listingId === LISTING_ID)
      .sort(
        (a, b) => a.displayOrder - b.displayOrder || a.createdAt.getTime() - b.createdAt.getTime(),
      );
  const listingMedia = {
    findMany: async () => sorted().map((item) => ({ ...item })),
    findFirst: async ({ where }: { where: { id: string } }) =>
      media.find((item) => item.id === where.id) ?? null,
    create: async ({ data }: { data: Omit<MediaRow, "id" | "createdAt"> }) => {
      const created = { ...data, id: mediaId(900 + ++counter), createdAt: new Date() };
      media.push(created);
      return { ...created };
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<MediaRow> }) => {
      const item = media.find((entry) => entry.id === where.id)!;
      Object.assign(item, data);
      return { ...item };
    },
    updateMany: async ({ data }: { data: Partial<MediaRow> }) => {
      media.forEach((item) => Object.assign(item, data));
      return { count: media.length };
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const index = media.findIndex((item) => item.id === where.id);
      return media.splice(index, 1)[0];
    },
  };
  const listingChange = { deleteMany: async () => ({ count: 0 }) };
  const tx = { listingMedia, listingChange, $queryRaw: async () => [] };
  const database = {
    user: {
      findUnique: async () => ({
        id: "user-1",
        isActive: true,
        roles: (options.roles ?? ["PROVIDER"]).map((role) => ({ role })),
        providerProfile: options.roles && !options.roles.includes("PROVIDER") ? null : provider,
      }),
    },
    listing: {
      findUnique: async () => ({
        id: LISTING_ID,
        providerId: options.providerId ?? provider.id,
        status: options.status ?? "DRAFT",
        archivedAt: null,
        listingType: "LONG_TERM",
      }),
    },
    listingMedia,
    $transaction: async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
  } as unknown as PrismaClient;
  return { database, storage, media, deletedObjects, presigned };
}

async function call(
  options: Options & { method: string; url: string; body?: unknown },
  env = setup(options),
) {
  const { createListingMediaRouter } = await import("./media.routes");
  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = "clerk-user-1";
    next();
  };
  const router = createListingMediaRouter(env.database, authenticate, env.storage);
  const result = await new Promise<{
    status: number;
    body: { success: boolean; data?: unknown; error?: { code: string } };
  }>((resolve, reject) => {
    const req = {
      method: options.method,
      url: options.url,
      originalUrl: options.url,
      baseUrl: "",
      headers: {},
      body: options.body,
      query: {},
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
      json(body: never) {
        resolve({ status, body });
        return this;
      },
    } as unknown as Response;
    (router as unknown as (rq: Request, rs: Response, next: NextFunction) => void)(req, res, ((
      error?: unknown,
    ) => (error ? reject(error) : reject(new Error("Route not matched")))) as NextFunction);
  });
  return { ...result, env };
}

const presignBody = { fileName: "Living Room.JPG", contentType: "image/jpeg", sizeBytes: 2048 };
function confirmBody(key: string, mediaType = "IMAGE", extra: Record<string, unknown> = {}) {
  return { storageKey: key, fileUrl: `${PUBLIC_BASE}/${key}`, mediaType, ...extra };
}
const newKey = (name = "photo.jpg") =>
  `listings/${LISTING_ID}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-${name}`;

// ---------- Validation ----------

test("upload validation accepts allowed images and videos within limits", () => {
  assert.equal(
    validateMediaUpload({ fileName: "a.png", contentType: "image/png", sizeBytes: MAX_IMAGE_BYTES })
      .data?.mediaType,
    "IMAGE",
  );
  assert.equal(
    validateMediaUpload({
      fileName: "a.webm",
      contentType: "video/webm",
      sizeBytes: MAX_VIDEO_BYTES,
    }).data?.mediaType,
    "VIDEO",
  );
});

test("upload validation rejects oversized images and videos and unsupported MIME types", () => {
  assert.equal(
    validateMediaUpload({
      fileName: "a.jpg",
      contentType: "image/jpeg",
      sizeBytes: MAX_IMAGE_BYTES + 1,
    }).errors[0]?.field,
    "sizeBytes",
  );
  assert.equal(
    validateMediaUpload({
      fileName: "a.mp4",
      contentType: "video/mp4",
      sizeBytes: MAX_VIDEO_BYTES + 1,
    }).errors[0]?.field,
    "sizeBytes",
  );
  assert.equal(
    validateMediaUpload({ fileName: "a.gif", contentType: "image/gif", sizeBytes: 100 }).errors[0]
      ?.field,
    "contentType",
  );
  assert.equal(
    validateMediaUpload({ fileName: "a.svg", contentType: "image/svg+xml", sizeBytes: 100 })
      .errors[0]?.field,
    "contentType",
  );
  assert.equal(
    validateMediaUpload({ fileName: "a.jpg", contentType: "image/jpeg", sizeBytes: 0 }).errors[0]
      ?.field,
    "sizeBytes",
  );
});

test("file names are sanitized and use the MIME-derived extension", () => {
  assert.equal(sanitizeFileName("../../My Flat (1).PHP.jpg", "jpg"), "my-flat-1-php.jpg");
  assert.equal(sanitizeFileName("###", "png"), "file.png");
});

// ---------- Presign ----------

test("presign returns a listing-scoped key, upload URL and public file URL", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: presignBody,
  });
  assert.equal(result.status, 200);
  const data = result.body.data as {
    uploadUrl: string;
    storageKey: string;
    fileUrl: string;
    mediaType: string;
    expiresInSeconds: number;
  };
  assert.match(
    data.storageKey,
    new RegExp(`^listings/${LISTING_ID}/[0-9a-f-]{36}-living-room\\.jpg$`),
  );
  assert.equal(data.fileUrl, `${PUBLIC_BASE}/${data.storageKey}`);
  assert.equal(data.mediaType, "IMAGE");
  assert.equal(data.expiresInSeconds, 900);
  assert.deepEqual(result.env.presigned[0], {
    key: data.storageKey,
    contentType: "image/jpeg",
    size: 2048,
  });
});

test("presign rejects an oversized image with a validation error", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: { ...presignBody, sizeBytes: MAX_IMAGE_BYTES + 1 },
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.error?.code, "VALIDATION_ERROR");
});

test("presign rejects the 16th media item", async () => {
  const media = Array.from({ length: 15 }, (_, i) => row(i));
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: presignBody,
    media,
  });
  assert.equal(result.status, 409);
  assert.equal(result.body.error?.code, "MEDIA_LIMIT_REACHED");
});

test("presign rejects a third video", async () => {
  const media = [row(0), row(1, { mediaType: "VIDEO" }), row(2, { mediaType: "VIDEO" })];
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: { fileName: "tour.mp4", contentType: "video/mp4", sizeBytes: 4096 },
    media,
  });
  assert.equal(result.status, 409);
  assert.equal(result.body.error?.code, "VIDEO_LIMIT_REACHED");
});

test("presign returns 503 when R2 is not configured", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: presignBody,
    configured: false,
  });
  assert.equal(result.status, 503);
  assert.equal(result.body.error?.code, "MEDIA_STORAGE_NOT_CONFIGURED");
});

// ---------- Authorization and status guard ----------

test("non-owner providers receive 403 FORBIDDEN", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: presignBody,
    providerId: "another-provider",
  });
  assert.equal(result.status, 403);
  assert.equal(result.body.error?.code, "FORBIDDEN");
});

test("customer accounts receive 403 FORBIDDEN", async () => {
  const result = await call({
    method: "DELETE",
    url: `/${LISTING_ID}/media/${mediaId(0)}`,
    roles: ["CUSTOMER"],
    media: [row(0)],
  });
  assert.equal(result.status, 403);
  assert.equal(result.body.error?.code, "FORBIDDEN");
});

test("listings in admin review return 409 LISTING_NOT_EDITABLE for every media mutation", async () => {
  for (const [method, url, body] of [
    ["POST", `/${LISTING_ID}/media/presign`, presignBody],
    ["POST", `/${LISTING_ID}/media`, confirmBody(newKey())],
    ["PATCH", `/${LISTING_ID}/media/reorder`, { items: [{ id: mediaId(0), displayOrder: 0 }] }],
    ["DELETE", `/${LISTING_ID}/media/${mediaId(0)}`, undefined],
  ] as const) {
    const result = await call({ method, url, body, status: "PENDING_REVIEW", media: [row(0)] });
    assert.equal(result.status, 409, `${method} ${url}`);
    assert.equal(result.body.error?.code, "LISTING_NOT_EDITABLE");
  }
});

test("a non-UUID listing id returns 404 LISTING_NOT_FOUND", async () => {
  const result = await call({
    method: "POST",
    url: "/not-a-uuid/media/presign",
    body: presignBody,
  });
  assert.equal(result.status, 404);
  assert.equal(result.body.error?.code, "LISTING_NOT_FOUND");
});

// ---------- Confirm ----------

test("the first confirmed image becomes the cover at displayOrder 0", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey()),
  });
  assert.equal(result.status, 201);
  const data = result.body.data as Record<string, unknown>;
  assert.equal(data.isPrimary, true);
  assert.equal(data.displayOrder, 0);
  assert.equal("storageKey" in data, false);
});

test("later images are appended without replacing the existing cover", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey()),
    media: [row(0, { isPrimary: true, displayOrder: 0 }), row(1, { displayOrder: 4 })],
  });
  assert.equal(result.status, 201);
  const data = result.body.data as { isPrimary: boolean; displayOrder: number };
  assert.equal(data.isPrimary, false);
  assert.equal(data.displayOrder, 5);
});

test("requesting isPrimary on a new image moves the cover", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey(), "IMAGE", { isPrimary: true }),
    media: [row(0, { isPrimary: true })],
  });
  assert.equal(result.status, 201);
  assert.equal(result.env.media.filter((item) => item.isPrimary).length, 1);
  assert.equal(
    result.env.media.find((item) => item.isPrimary)?.id,
    (result.body.data as { id: string }).id,
  );
});

test("a video never becomes the cover, even when it is the first item", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey("tour.mp4"), "VIDEO"),
    stored: { contentType: "video/mp4", sizeBytes: 5000 },
  });
  assert.equal(result.status, 201);
  assert.equal((result.body.data as { isPrimary: boolean }).isPrimary, false);
});

test("confirm rejects keys belonging to another listing", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(
      "listings/22222222-2222-4222-8222-222222222222/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-photo.jpg",
    ),
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.error?.code, "VALIDATION_ERROR");
});

test("confirm rejects a file URL that does not match the storage key", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: { ...confirmBody(newKey()), fileUrl: "https://evil.test/photo.jpg" },
  });
  assert.equal(result.status, 400);
});

test("confirm rejects uploads that are missing from storage", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey()),
    stored: null,
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.error?.code, "MEDIA_NOT_UPLOADED");
});

test("confirm deletes and rejects a stored object whose real type differs from the declared type", async () => {
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey()),
    stored: { contentType: "video/mp4", sizeBytes: 5000 },
  });
  assert.equal(result.status, 400);
  assert.deepEqual(result.env.deletedObjects, [newKey()]);
});

test("confirm re-checks the per-listing quota", async () => {
  const media = Array.from({ length: 15 }, (_, i) => row(i));
  const result = await call({
    method: "POST",
    url: `/${LISTING_ID}/media`,
    body: confirmBody(newKey()),
    media,
  });
  assert.equal(result.status, 409);
  assert.equal(result.body.error?.code, "MEDIA_LIMIT_REACHED");
});

// ---------- Reorder ----------

test("reorder updates order and switches the cover atomically", async () => {
  const media = [row(0, { isPrimary: true }), row(1), row(2, { mediaType: "VIDEO" })];
  const result = await call({
    method: "PATCH",
    url: `/${LISTING_ID}/media/reorder`,
    media,
    body: {
      items: [
        { id: mediaId(2), displayOrder: 0 },
        { id: mediaId(1), displayOrder: 1, isPrimary: true },
        { id: mediaId(0), displayOrder: 2 },
      ],
    },
  });
  assert.equal(result.status, 200);
  const items = (
    result.body.data as { media: Array<{ id: string; isPrimary: boolean; displayOrder: number }> }
  ).media;
  assert.deepEqual(
    items.map((item) => item.id),
    [mediaId(2), mediaId(1), mediaId(0)],
  );
  assert.deepEqual(
    items.map((item) => item.displayOrder),
    [0, 1, 2],
  );
  assert.deepEqual(
    items.map((item) => item.isPrimary),
    [false, true, false],
  );
});

test("reorder rejects a video as the cover", async () => {
  const media = [row(0, { isPrimary: true }), row(1, { mediaType: "VIDEO" })];
  const result = await call({
    method: "PATCH",
    url: `/${LISTING_ID}/media/reorder`,
    media,
    body: {
      items: [
        { id: mediaId(0), displayOrder: 0 },
        { id: mediaId(1), displayOrder: 1, isPrimary: true },
      ],
    },
  });
  assert.equal(result.status, 400);
});

test("reorder rejects multiple covers and ids from other listings", async () => {
  const media = [row(0, { isPrimary: true }), row(1)];
  const twoCovers = await call({
    method: "PATCH",
    url: `/${LISTING_ID}/media/reorder`,
    media,
    body: {
      items: [
        { id: mediaId(0), displayOrder: 0, isPrimary: true },
        { id: mediaId(1), displayOrder: 1, isPrimary: true },
      ],
    },
  });
  assert.equal(twoCovers.status, 400);
  const foreign = await call({
    method: "PATCH",
    url: `/${LISTING_ID}/media/reorder`,
    media,
    body: {
      items: [
        { id: mediaId(0), displayOrder: 0 },
        { id: mediaId(99), displayOrder: 1 },
      ],
    },
  });
  assert.equal(foreign.status, 400);
});

// ---------- Delete ----------

test("deleting the cover promotes the lowest-order remaining image and renormalizes order", async () => {
  const media = [
    row(0, { mediaType: "VIDEO", displayOrder: 0 }),
    row(1, { isPrimary: true, displayOrder: 1 }),
    row(2, { displayOrder: 2 }),
    row(3, { displayOrder: 3 }),
  ];
  const result = await call({ method: "DELETE", url: `/${LISTING_ID}/media/${mediaId(1)}`, media });
  assert.equal(result.status, 200);
  const items = (
    result.body.data as { media: Array<{ id: string; isPrimary: boolean; displayOrder: number }> }
  ).media;
  assert.deepEqual(
    items.map((item) => item.id),
    [mediaId(0), mediaId(2), mediaId(3)],
  );
  assert.deepEqual(
    items.map((item) => item.displayOrder),
    [0, 1, 2],
  );
  assert.deepEqual(
    items.map((item) => item.isPrimary),
    [false, true, false],
  );
  assert.deepEqual(result.env.deletedObjects, [`listings/${LISTING_ID}/key-1`]);
});

test("deleting unknown media returns 404 MEDIA_NOT_FOUND", async () => {
  const result = await call({
    method: "DELETE",
    url: `/${LISTING_ID}/media/${mediaId(42)}`,
    media: [row(0)],
  });
  assert.equal(result.status, 404);
  assert.equal(result.body.error?.code, "MEDIA_NOT_FOUND");
});

// ---------- Private bucket (no public base URL) ----------

test("storage config honours S3_ENDPOINT and treats an empty public base URL as a private bucket", async () => {
  const base = { R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET_NAME: "bucket" };
  const tigris = createR2Storage({
    ...base,
    S3_ENDPOINT: "https://t3.storage.dev",
    R2_PUBLIC_BASE_URL: "",
  });
  assert.equal(tigris.isConfigured(), true);
  assert.equal(tigris.publicUrlFor("listings/x/a.jpg"), null);
  const signed = new URL(await tigris.createPresignedDownloadUrl("listings/x/a.jpg", 600));
  assert.match(signed.hostname, /t3\.storage\.dev$/);
  assert.equal(signed.searchParams.get("X-Amz-Expires"), "600");
  const put = new URL(
    await tigris.createPresignedPutUrl("listings/x/a.jpg", "image/jpeg", 2048, 900),
  );
  assert.equal(put.hostname, "t3.storage.dev");
  assert.equal(put.pathname, "/bucket/listings/x/a.jpg");
  assert.equal(put.searchParams.get("X-Amz-SignedHeaders"), "host");
  assert.equal(
    [...put.searchParams.keys()].some((key) => key.toLowerCase().includes("checksum")),
    false,
  );
  assert.equal(createR2Storage(base).isConfigured(), false);
  const r2 = createR2Storage({
    ...base,
    R2_ACCOUNT_ID: "acct",
    R2_PUBLIC_BASE_URL: "https://pub.r2.dev/",
  });
  assert.equal(r2.isConfigured(), true);
  assert.equal(r2.publicUrlFor("k.jpg"), "https://pub.r2.dev/k.jpg");
});

test("private bucket: presign returns a signed preview URL and confirm stores a null fileUrl", async () => {
  const presign = await call({
    method: "POST",
    url: `/${LISTING_ID}/media/presign`,
    body: presignBody,
    privateBucket: true,
  });
  assert.equal(presign.status, 200);
  const { storageKey, fileUrl } = presign.body.data as { storageKey: string; fileUrl: string };
  assert.equal(fileUrl, `https://private.test/${storageKey}?signed-get=3600`);

  const env = setup({ privateBucket: true });
  const key = newKey();
  const confirm = await call(
    {
      method: "POST",
      url: `/${LISTING_ID}/media`,
      body: { storageKey: key, fileUrl: "https://anything.test/preview", mediaType: "IMAGE" },
      privateBucket: true,
    },
    env,
  );
  assert.equal(confirm.status, 201);
  assert.equal(env.media[0]?.fileUrl, null);
  assert.equal(
    (confirm.body.data as { fileUrl: string }).fileUrl,
    `https://private.test/${key}?signed-get=3600`,
  );
});

test("private bucket: returned media items carry fresh signed GET URLs", async () => {
  const media = [row(0, { fileUrl: null, isPrimary: true }), row(1, { fileUrl: null })];
  const result = await call({
    method: "DELETE",
    url: `/${LISTING_ID}/media/${mediaId(1)}`,
    media,
    privateBucket: true,
  });
  assert.equal(result.status, 200);
  const items = (result.body.data as { media: Array<{ fileUrl: string; storageKey?: string }> })
    .media;
  assert.deepEqual(
    items.map((item) => item.fileUrl),
    [`https://private.test/listings/${LISTING_ID}/key-0?signed-get=3600`],
  );
  assert.equal(items[0]?.storageKey, undefined);
});
