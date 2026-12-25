import { Router, type Request, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { createRequireAdmin } from "../admin/admin.middleware";
import { requireClerkSession } from "../auth/auth.middleware";
import { sendListingError } from "../../core/errors";
import { createAnalyticsService } from "./analytics.service";
import { parseAnalyticsQuery, parseProviderPage } from "./analytics.validation";

/**
 * Mounted at /api/v1/admin/analytics. Every route needs a Clerk session and an active ADMIN (checked in
 * PostgreSQL by the shared admin middleware). Query: period (7d|30d|90d|12m|custom, default 30d), from/to
 * (YYYY-MM-DD, custom only), providerId (ProviderProfile UUID), listingType (LONG_TERM|SHORT_TERM).
 *
 * - GET /overview        totals, status breakdowns, gross booking value and time-series trends
 * - GET /providers       per-provider performance table (page, limit)
 * - GET /providers.csv   the same table for all matching providers, as a CSV download
 */
export function createAnalyticsRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession as RequestHandler,
  now: () => Date = () => new Date(),
) {
  const router = Router();
  const service = createAnalyticsService(database);

  router.use(authenticate, createRequireAdmin(database));

  const query = (req: Request) => req.query as Record<string, unknown>;

  router.get("/overview", async (req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        data: await service.overview(parseAnalyticsQuery(query(req), now())),
      });
    } catch (error) {
      sendListingError(res, error);
    }
  });

  router.get("/providers", async (req: Request, res: Response) => {
    try {
      const filters = parseAnalyticsQuery(query(req), now());
      const result = await service.providers(filters, parseProviderPage(query(req)));
      res.json({ success: true, ...result });
    } catch (error) {
      sendListingError(res, error);
    }
  });

  router.get("/providers.csv", async (req: Request, res: Response) => {
    try {
      const { filename, csv } = await service.providersCsv(parseAnalyticsQuery(query(req), now()));
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Cache-Control", "no-store");
      res.status(200).send(csv);
    } catch (error) {
      sendListingError(res, error);
    }
  });

  return router;
}

export default createAnalyticsRouter();
