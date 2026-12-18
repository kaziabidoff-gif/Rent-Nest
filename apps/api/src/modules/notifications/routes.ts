import { Router, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/middleware";
import { bootstrapUser } from "../auth/user-service";
import { sendListingError } from "../listings/errors";
import { createNotificationsService } from "./service";

type ResolveUser = (clerkUserId: string) => Promise<{ id: string }>;

/** Mounted at /api/v1/notifications. Every route needs a Clerk session; inactive users are refused by bootstrapUser. */
export function createNotificationsRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession as RequestHandler,
  resolveUser: ResolveUser = bootstrapUser,
) {
  const router = Router();
  const service = createNotificationsService(database);

  router.use(authenticate);

  const userId = async (res: Response) => (await resolveUser(res.locals.clerkUserId as string)).id;

  router.get("/", async (_req, res) => {
    try {
      return res.json({ success: true, data: await service.list(await userId(res)) });
    } catch (error) {
      return sendListingError(res, error);
    }
  });

  router.post("/read-all", async (_req, res) => {
    try {
      return res.json({ success: true, data: await service.markAllRead(await userId(res)) });
    } catch (error) {
      return sendListingError(res, error);
    }
  });

  router.patch("/:id/read", async (req, res) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] ?? "" : req.params.id;
      return res.json({ success: true, data: await service.markRead(await userId(res), id) });
    } catch (error) {
      return sendListingError(res, error);
    }
  });

  return router;
}

export default createNotificationsRouter();
