import { getAuth } from "@clerk/express";
import { UserRole } from "@prisma/client";
import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "../auth/types";
import { prisma } from "../../core/db";

export type BookingUser = {
  id: string;
  roles: UserRole[];
  providerProfile: { id: string; verificationStatus: string } | null;
};

export async function requireBookingUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const clerkUserId = getAuth(req).userId;
    if (!clerkUserId)
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHENTICATED", message: "A valid Clerk session is required." },
      });
    const user = await prisma.user.findUnique({
      where: { clerkUserId },
      include: { roles: { select: { role: true } }, providerProfile: true },
    });
    if (!user || !user.isActive)
      return res.status(403).json({
        success: false,
        error: {
          code: "APPLICATION_USER_REQUIRED",
          message: "An active Rent & Nest account is required.",
        },
      });
    res.locals.bookingUser = {
      id: user.id,
      roles: user.roles.map((entry) => entry.role),
      providerProfile: user.providerProfile,
    } satisfies BookingUser;
    return next();
  } catch {
    return res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
    });
  }
}

export function requireBookingRole(role: UserRole) {
  return (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = res.locals.bookingUser as BookingUser | undefined;
    if (!user?.roles.includes(role))
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Your account cannot perform this action." },
      });
    return next();
  };
}
