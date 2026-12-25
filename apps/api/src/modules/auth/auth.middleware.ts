import { getAuth } from "@clerk/express";
import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "./auth.types";

export function requireClerkSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { userId } = getAuth(req);
  if (!userId) {
    return res.status(401).json({
      success: false,
      error: { code: "UNAUTHENTICATED", message: "A valid Clerk session is required." },
    });
  }
  res.locals.clerkUserId = userId;
  return next();
}
