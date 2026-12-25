import { Router, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { generationLimit } from "../listings/listings.generation-limit";
import { sendError } from "../listings/listings.http";
import { createAiDescriptionService } from "./ai-description.service";

export function createAiDescriptionRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession,
  // A parameter so each test can start with a fresh count.
  limit: RequestHandler = generationLimit,
) {
  const router = Router();
  const service = createAiDescriptionService(database);

  router.post(
    "/generate-description",
    authenticate,
    limit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const data = await service.generateListingDescription(
          res.locals.clerkUserId as string,
          req.body,
        );
        return res.json({ success: true, data });
      } catch (error) {
        return sendError(res, error, {
          status: 502,
          code: "AI_GENERATION_FAILED",
          message: "The description could not be generated. Please try again.",
        });
      }
    },
  );

  return router;
}

export default createAiDescriptionRouter();
