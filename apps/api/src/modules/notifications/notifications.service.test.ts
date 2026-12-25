import test from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const MINE = "e0000000-0000-4000-8000-000000000001";
const THEIRS = "e0000000-0000-4000-8000-000000000002";

function database() {
  const rows = [
    { id: MINE, userId: "user-1", isRead: false },
    { id: THEIRS, userId: "user-2", isRead: false },
  ];
  const matches = (
    row: (typeof rows)[number],
    where: { id?: string; userId: string; isRead?: boolean },
  ) =>
    row.userId === where.userId &&
    (where.id === undefined || row.id === where.id) &&
    (where.isRead === undefined || row.isRead === where.isRead);
  const db = {
    notification: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        rows.filter((row) => matches(row, where)),
      count: async ({ where }: { where: { userId: string; isRead?: boolean } }) =>
        rows.filter((row) => matches(row, where)).length,
      updateMany: async ({
        where,
      }: {
        where: { id?: string; userId: string; isRead?: boolean };
      }) => {
        const hit = rows.filter((row) => matches(row, where));
        for (const row of hit) row.isRead = true;
        return { count: hit.length };
      },
    },
  } as unknown as PrismaClient;
  return { db, rows };
}

test("users only see and mark their own notifications", async () => {
  const { createNotificationsService } = await import("./notifications.service");
  const { db, rows } = database();
  const service = createNotificationsService(db);

  const list = await service.list("user-1");
  assert.deepEqual(
    list.notifications.map(({ id }) => id),
    [MINE],
  );
  assert.equal(list.unread, 1);

  await assert.rejects(service.markRead("user-1", THEIRS), { code: "NOTIFICATION_NOT_FOUND" });
  await assert.rejects(service.markRead("user-1", "not-a-uuid"), {
    code: "NOTIFICATION_NOT_FOUND",
  });
  assert.equal(rows[1]!.isRead, false);

  assert.deepEqual(await service.markRead("user-1", MINE), { id: MINE, isRead: true });
  assert.deepEqual(await service.markAllRead("user-2"), { updated: 1 });
});
