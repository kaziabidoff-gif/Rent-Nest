import { Router, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { createListingsService, ListingServiceError } from "./listings.service";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { rateLimit } from "../../core/rate-limit";

function sendError(
  res: Response,
  error: unknown,
  fallback: { status: number; code: string; message: string },
) {
  const status = error instanceof ListingServiceError ? error.statusCode : fallback.status;
  const code = error instanceof ListingServiceError ? error.code : fallback.code;
  const message = error instanceof ListingServiceError ? error.message : fallback.message;
  const details = error instanceof ListingServiceError ? error.details : undefined;
  if (!(error instanceof ListingServiceError)) console.error(`[LISTINGS] ${fallback.code}:`, error);
  return res
    .status(status)
    .json({ success: false, error: { code, message, ...(details ? { details } : {}) } });
}

function param(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function createListingsRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession,
  storage: MediaStorage = r2Storage,
) {
  const router = Router();
  const service = createListingsService(database, storage);
  // Each generation spends Gemini quota; checked after auth so signed-out callers still get 401.
  const generationLimit = rateLimit({ windowMs: 60_000, max: 10 });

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

  router.post("/", authenticate, async (req: AuthenticatedRequest, res) => {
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

  router.post(
    "/generate-description",
    authenticate,
    generationLimit,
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

  router.post(
    "/price-coach",
    authenticate,
    generationLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const data = await service.generatePriceCoachAdvice(
          res.locals.clerkUserId as string,
          req.body,
        );
        return res.json({ success: true, data });
      } catch (error) {
        return sendError(res, error, {
          status: 502,
          code: "AI_PRICE_COACH_FAILED",
          message: "The price coach could not generate guidance. Please try again.",
        });
      }
    },
  );

  router.patch("/:id", authenticate, async (req: AuthenticatedRequest, res) => {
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

  router.post("/:id/media/presign", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.createMediaPresignedUpload(
        res.locals.clerkUserId as string,
        param(req.params.id),
        req.body,
      );
      return res.json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 502,
        code: "MEDIA_PRESIGN_FAILED",
        message: "An upload URL could not be created. Please try again.",
      });
    }
  });

  router.post("/:id/media", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.confirmListingMediaUpload(
        res.locals.clerkUserId as string,
        param(req.params.id),
        req.body,
      );
      return res.status(201).json({ success: true, data });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "MEDIA_CONFIRM_FAILED",
        message: "The uploaded file could not be attached.",
      });
    }
  });

  router.patch("/:id/media/reorder", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.reorderListingMedia(
        res.locals.clerkUserId as string,
        param(req.params.id),
        req.body,
      );
      return res.json({ success: true, data: { media: data } });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "MEDIA_REORDER_FAILED",
        message: "The media order could not be saved.",
      });
    }
  });

  router.delete("/:id/media/:mediaId", authenticate, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await service.deleteListingMedia(
        res.locals.clerkUserId as string,
        param(req.params.id),
        param(req.params.mediaId),
      );
      return res.json({ success: true, data: { media: data } });
    } catch (error) {
      return sendError(res, error, {
        status: 500,
        code: "MEDIA_DELETE_FAILED",
        message: "The media item could not be deleted.",
      });
    }
  });

  return router;
}

export default createListingsRouter();
