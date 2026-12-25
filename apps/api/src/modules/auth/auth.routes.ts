import { Router } from "express";
import type { AuthenticatedRequest } from "./auth.types";
import { AuthServiceError, bootstrapUser, getMappedUser } from "./auth.user-service";
import { requireClerkSession } from "./auth.middleware";

const router = Router();

function sendServiceError(res: import("express").Response, error: unknown) {
  if (error instanceof AuthServiceError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    });
  }

  console.error("[AUTH] Unexpected authentication service error:", error);

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
    },
  });
}

router.use(requireClerkSession);

router.post("/bootstrap", async (req: AuthenticatedRequest, res) => {
  try {
    const user = await bootstrapUser(res.locals.clerkUserId as string);
    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return sendServiceError(res, error);
  }
});

router.get("/me", async (req: AuthenticatedRequest, res) => {
  try {
    const user = await getMappedUser(res.locals.clerkUserId as string);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: "USER_NOT_BOOTSTRAPPED",
          message: "The application user has not been created.",
        },
      });
    }
    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return sendServiceError(res, error);
  }
});

export default router;
