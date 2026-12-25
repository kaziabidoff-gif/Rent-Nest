import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { isBookingConflict } from "./bookings.conflict";

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("x", { code, clientVersion: "test", meta });

test("exclusion, serialisation and deadlock failures count as a lost race", () => {
  assert.equal(
    isBookingConflict(known("P2039", { driverAdapterError: { cause: { code: "23P01" } } })),
    true,
  ); // Prisma 7 + pg adapter
  assert.equal(
    isBookingConflict(known("P2039", { driverAdapterError: { cause: { code: "40001" } } })),
    true,
  );
  assert.equal(isBookingConflict(known("P2034")), true);
  assert.equal(isBookingConflict(known("P2004")), true);
});

test("other database errors are not hidden as conflicts", () => {
  assert.equal(
    isBookingConflict(known("P2039", { driverAdapterError: { cause: { code: "23503" } } })),
    false,
  ); // foreign key
  assert.equal(isBookingConflict(known("P2002")), false);
  assert.equal(isBookingConflict(new Error("boom")), false);
  assert.equal(isBookingConflict(null), false);
});
