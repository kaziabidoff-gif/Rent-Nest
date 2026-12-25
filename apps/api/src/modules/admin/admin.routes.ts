import { Router, type Request, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import { sendListingError } from "../../core/errors";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { createRequireAdmin } from "./admin.middleware";
import { createAdminService } from "./admin.service";
import {
  parseAuditFilters,
  parseBroadcast,
  parseChangeDecision,
  parseIdCheck,
  parseListingDecision,
  parseListingFilters,
  parsePage,
  parseProviderDecision,
  parseProviderFilters,
  parseRoles,
  parseUserFilters,
  parseUserUpdate,
} from "./admin.validation";

/** Mounted at /api/v1/admin. Every route needs a Clerk session and an active ADMIN (checked in PostgreSQL). */
export function createAdminRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession as RequestHandler,
  storage: MediaStorage = r2Storage,
) {
  const router = Router();
  const service = createAdminService(database, storage);

  router.use(authenticate, createRequireAdmin(database));

  const adminId = (res: Response) => res.locals.adminUserId as string;
  const param = (req: Request, key: string) => {
    const value = req.params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const query = (req: Request) => req.query as Record<string, unknown>;

  /** Wraps a handler so every error goes through the shared JSON error envelope. */
  const handle =
    (status: number, run: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
    async (req, res) => {
      try {
        const result = await run(req, res);
        // List endpoints already return `{ data, pagination }`; everything else is wrapped in `data`.
        const body =
          result && typeof result === "object" && "pagination" in result
            ? result
            : { data: result };
        res.status(status).json({ success: true, ...body });
      } catch (error) {
        sendListingError(res, error);
      }
    };

  router.get(
    "/overview",
    handle(200, () => service.overview()),
  );

  router.get(
    "/users",
    handle(200, (req) => service.listUsers(parseUserFilters(query(req)))),
  );
  router.get(
    "/users/:id",
    handle(200, (req) => service.getUser(param(req, "id"))),
  );
  router.patch(
    "/users/:id",
    handle(200, (req, res) =>
      service.updateUser(adminId(res), param(req, "id"), parseUserUpdate(req.body)),
    ),
  );
  router.put(
    "/users/:id/roles",
    handle(200, (req, res) =>
      service.setRoles(adminId(res), param(req, "id"), parseRoles(req.body)),
    ),
  );

  router.get(
    "/providers",
    handle(200, (req) => service.listProviders(parseProviderFilters(query(req)))),
  );
  router.get(
    "/providers/:id",
    handle(200, (req) => service.getProvider(param(req, "id"))),
  );
  router.patch(
    "/providers/:id",
    handle(200, (req, res) =>
      service.decideProvider(adminId(res), param(req, "id"), parseProviderDecision(req.body)),
    ),
  );

  router.patch(
    "/providers/:id/id-check",
    handle(200, (req, res) =>
      service.setIdChecked(adminId(res), param(req, "id"), parseIdCheck(req.body)),
    ),
  );

  router.get(
    "/listings",
    handle(200, (req) => service.listListings(parseListingFilters(query(req)))),
  );
  router.get(
    "/listings/:id",
    handle(200, (req) => service.getListing(param(req, "id"))),
  );
  router.post(
    "/listings/:id/decision",
    handle(201, (req, res) =>
      service.decideListing(adminId(res), param(req, "id"), parseListingDecision(req.body)),
    ),
  );

  router.post(
    "/listings/:id/changes",
    handle(200, (req, res) =>
      service.decideChange(adminId(res), param(req, "id"), parseChangeDecision(req.body)),
    ),
  );

  router.post(
    "/notifications",
    handle(201, (req, res) => service.sendNotification(adminId(res), parseBroadcast(req.body))),
  );

  // Read-only by design: there is no route to edit or delete audit rows.
  router.get(
    "/audit",
    handle(200, (req) => service.listAudit(parseAuditFilters(query(req)))),
  );

  router.get(
    "/moderation",
    handle(200, (req) => service.moderationHistory(parsePage(query(req)))),
  );

  return router;
}

export default createAdminRouter();
