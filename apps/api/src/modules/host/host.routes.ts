import { Router, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import { bootstrapUser } from "../auth/auth.user-service";
import { rateLimit } from "../../core/rate-limit";
import { sendListingError } from "../../core/errors";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { createHostService } from "./host.service";
import { parseApplication, parseDocumentPresign } from "./host.validation";

/** Mounted at /api/v1/host. Any signed-in user may apply; the application is always the caller's own. */
export function createHostRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession as RequestHandler,
  storage: MediaStorage = r2Storage,
  resolveUserId: (clerkUserId: string) => Promise<string> = async (clerkUserId) =>
    (await bootstrapUser(clerkUserId)).id,
) {
  const router = Router();
  const service = createHostService(database, storage);
  const writeLimit = rateLimit({ windowMs: 60_000, max: 20 });
  router.use(authenticate);

  const handle =
    (status: number, run: (userId: string, body: unknown) => Promise<unknown>): RequestHandler =>
    async (req, res: Response) => {
      try {
        const userId = await resolveUserId(res.locals.clerkUserId as string);
        res.status(status).json({ success: true, data: await run(userId, req.body) });
      } catch (error) {
        sendListingError(res, error);
      }
    };

  router.get(
    "/application",
    handle(200, (userId) => service.getApplication(userId)),
  );
  router.post(
    "/application/document/presign",
    writeLimit,
    handle(200, (userId, body) => service.presignDocument(userId, parseDocumentPresign(body))),
  );
  router.post(
    "/application",
    writeLimit,
    handle(201, (userId, body) => service.submit(userId, parseApplication(body, userId))),
  );

  return router;
}

export default createHostRouter();
