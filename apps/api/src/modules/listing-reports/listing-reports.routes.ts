import { Router, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { createRequireAdmin } from "../admin/admin.middleware";
import { requireClerkSession } from "../auth/auth.middleware";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { param, sendError } from "../listings/listings.http";
import { createListingReportsService } from "./listing-reports.service";

/** Mounted at /api/v1/listing-reports. Anyone signed in may report; only admins read and decide. */
export function createListingReportsRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession,
) {
  const router = Router();
  const service = createListingReportsService(database);
  const requireAdmin = createRequireAdmin(database);
  const failure = {
    status: 500,
    code: "LISTING_REPORT_FAILED",
    message: "The report could not be processed.",
  };

  router.post("/", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.report(
        res.locals.clerkUserId as string,
        req.body?.listingId,
        req.body?.reason,
      );
      return res.status(201).json({ success: true, data });
    } catch (error) {
      return sendError(res, error, failure);
    }
  });

  router.get("/", authenticate, requireAdmin, async (_req, res) => {
    try {
      return res.json({ success: true, data: await service.listOpen() });
    } catch (error) {
      return sendError(res, error, failure);
    }
  });

  router.patch("/:id", authenticate, requireAdmin, async (req, res) => {
    try {
      const data = await service.decide(
        res.locals.adminUserId as string,
        param(req.params.id),
        req.body?.decision,
      );
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, failure);
    }
  });

  return router;
}

export default createListingReportsRouter();
