import { Router, type RequestHandler } from "express";
import { screenFields } from "../../core/screen-fields";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { param, sendError } from "../listings/listings.http";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { createLongTermService } from "./long-term.service";

const screenListing = screenFields("LISTING", "title", "description");

export function createLongTermRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession,
  storage: MediaStorage = r2Storage,
) {
  const router = Router();
  const service = createLongTermService(database, storage);

  // Keep /me before /:id so the provider route cannot be interpreted as a listing ID.
  router.get("/me", authenticate, async (_req: AuthenticatedRequest, res) => {
    try {
      const data = await service.getMyListings(res.locals.clerkUserId as string);
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 503,
        code: "LISTINGS_UNAVAILABLE",
        message: "Your listings are temporarily unavailable.",
      });
    }
  });

  router.post("/", authenticate, screenListing, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.createLongTermListing(res.locals.clerkUserId as string, req.body);
      return res.status(201).json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "LISTING_CREATE_FAILED",
        message: "The listing could not be created.",
      });
    }
  });

  router.patch("/:id", authenticate, screenListing, async (req: AuthenticatedRequest, res) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await service.updateLongTermListing(
        res.locals.clerkUserId as string,
        id,
        req.body,
      );
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "LISTING_UPDATE_FAILED",
        message: "The listing could not be updated.",
      });
    }
  });

  router.post("/:id/submit", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.submitLongTermListing(
        res.locals.clerkUserId as string,
        param(req.params.id),
      );
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "LISTING_SUBMIT_FAILED",
        message: "The listing could not be submitted for review.",
      });
    }
  });

  router.post("/:id/status", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.setHomeStatus(
        res.locals.clerkUserId as string,
        param(req.params.id),
        req.body?.status,
      );
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "LISTING_STATUS_FAILED",
        message: "The listing status could not be changed.",
      });
    }
  });

  return router;
}

export default createLongTermRouter();
