import { Router, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { sendError } from "../listings/listings.http";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { createPublishedListingsService } from "./search.published-listings";

export function createSearchRouter(
  database: PrismaClient = prisma,
  // Unused: these addresses are public, but every listing router takes the same arguments.
  _authenticate?: RequestHandler,
  storage: MediaStorage = r2Storage,
) {
  const router = Router();
  const service = createPublishedListingsService(database, storage);

  router.get("/", async (req, res) => {
    try {
      const { data, pagination } = await service.listPublishedListings(
        req.query as Record<string, unknown>,
      );
      return res.json({ success: true, data, pagination });
    } catch (error) {
      return sendError(res, error, {
        status: 503,
        code: "LISTINGS_UNAVAILABLE",
        message: "Listings are temporarily unavailable.",
      });
    }
  });

  return router;
}

export default createSearchRouter();
