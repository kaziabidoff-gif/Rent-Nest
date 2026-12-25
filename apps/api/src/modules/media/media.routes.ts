import { Router, type RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { param, sendError } from "../listings/listings.http";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { createListingMediaService } from "./media.service";

export function createListingMediaRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession,
  storage: MediaStorage = r2Storage,
) {
  const router = Router();
  const service = createListingMediaService(database, storage);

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

export default createListingMediaRouter();
