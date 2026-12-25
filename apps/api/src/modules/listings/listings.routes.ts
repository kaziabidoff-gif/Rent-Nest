import { Router, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { sendError } from "../listings/listings.http";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { createListingsService } from "./listings.service";

export function createListingsRouter(
  database: PrismaClient = prisma,
  // Unused: these addresses are public, but every listing router takes the same arguments.
  _authenticate?: RequestHandler,
  storage: MediaStorage = r2Storage,
) {
  const router = Router();
  const service = createListingsService(database, storage);

  router.get("/:id", async (req, res) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await service.getPublishedListing(id);
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "LISTING_LOOKUP_FAILED",
        message: "The listing could not be loaded.",
      });
    }
  });

  return router;
}

export default createListingsRouter();
