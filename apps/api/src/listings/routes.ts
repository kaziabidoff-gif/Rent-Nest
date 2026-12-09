import { Router, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../db";
import { requireClerkSession } from "../auth/middleware";
import type { AuthenticatedRequest } from "../auth/types";
import { createListingsService, ListingServiceError } from "./service";

function sendError(res: Response, error: unknown, fallback: { status: number; code: string; message: string }) {
  const status = error instanceof ListingServiceError ? error.statusCode : fallback.status;
  const code = error instanceof ListingServiceError ? error.code : fallback.code;
  const message = error instanceof ListingServiceError ? error.message : fallback.message;
  const details = error instanceof ListingServiceError ? error.details : undefined;
  if (!(error instanceof ListingServiceError)) console.error(`[LISTINGS] ${fallback.code}:`, error);
  return res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) } });
}

export function createListingsRouter(database: PrismaClient = prisma, authenticate: RequestHandler = requireClerkSession) {
  const router = Router();
  const service = createListingsService(database);

  router.get("/", async (req, res) => {
    try {
      const data = await service.listPublishedListings(req.query as Record<string, unknown>);
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, { status: 503, code: "LISTINGS_UNAVAILABLE", message: "Listings are temporarily unavailable." });
    }
  });

  // Keep /me before /:id so the provider route cannot be interpreted as a listing ID.
  router.get("/me", authenticate, async (_req: AuthenticatedRequest, res) => {
    try {
      const data = await service.getMyListings(res.locals.clerkUserId as string);
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, { status: 503, code: "LISTINGS_UNAVAILABLE", message: "Your listings are temporarily unavailable." });
    }
  });

  router.get("/:id", async (req, res) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await service.getPublishedListing(id);
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, { status: 500, code: "LISTING_LOOKUP_FAILED", message: "The listing could not be loaded." });
    }
  });

  router.post("/", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.createLongTermListing(res.locals.clerkUserId as string, req.body);
      return res.status(201).json({ success: true, data });
    } catch (error) {
      return sendError(res, error, { status: 500, code: "LISTING_CREATE_FAILED", message: "The listing could not be created." });
    }
  });

  router.patch("/:id", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await service.updateLongTermListing(res.locals.clerkUserId as string, id, req.body);
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, { status: 500, code: "LISTING_UPDATE_FAILED", message: "The listing could not be updated." });
    }
  });

  return router;
}

export default createListingsRouter();
