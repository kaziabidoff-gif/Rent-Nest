import { UserRole, type PrismaClient } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";

/**
 * Allows the request only for an active application user who holds the ADMIN role in PostgreSQL.
 * Runs after the Clerk session check, so `res.locals.clerkUserId` is verified. The role is read on every
 * request, so removing ADMIN or deactivating a user takes effect immediately. Sets `res.locals.adminUserId`.
 */
export function createRequireAdmin(database: PrismaClient) {
  return async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await database.user.findUnique({
        where: { clerkUserId: res.locals.clerkUserId as string },
        select: { id: true, isActive: true, roles: { select: { role: true } } },
      });
      if (!user || !user.isActive || !user.roles.some(({ role }) => role === UserRole.ADMIN)) {
        return res.status(403).json({
          success: false,
          error: {
            code: "ADMIN_REQUIRED",
            message: "An active administrator account is required.",
          },
        });
      }
      res.locals.adminUserId = user.id;
      return next();
    } catch (error) {
      console.error("[ADMIN] Admin check failed", error);
      return res.status(500).json({
        success: false,
        error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
      });
    }
  };
}
