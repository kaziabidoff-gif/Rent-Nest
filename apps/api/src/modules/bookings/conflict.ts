import { Prisma } from "@prisma/client";

/**
 * True when a database error means "someone else got this period first". With Prisma 7's pg adapter an exclusion
 * violation arrives as P2039 with Postgres code 23P01 inside `meta`, a lost serialisation race as 40001/P2034, and
 * older engines used P2004. Matching on all of them keeps a lost race a friendly 409, never a 500.
 */
export function isBookingConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2004" || error.code === "P2034") return true;
  const cause = (error.meta as { driverAdapterError?: { cause?: { code?: string } } } | undefined)
    ?.driverAdapterError?.cause?.code;
  return cause === "23P01" || cause === "40001" || cause === "40P01";
}
