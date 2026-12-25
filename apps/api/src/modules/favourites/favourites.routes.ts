import { Router, type RequestHandler, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { requireClerkSession } from "../auth/auth.middleware";
import { bootstrapUser } from "../auth/auth.user-service";
import { sendListingError } from "../../core/errors";
import { createFavouritesService } from "./favourites.service";

type ResolveUser = (clerkUserId: string) => Promise<{ id: string }>;

/**
 * Mounted at /api/v1/favourites. Every route needs a Clerk session; the application user is
 * resolved (and created on first use) with `bootstrapUser`, so any signed-in user can save listings.
 */
export function createFavouritesRouter(
  database: PrismaClient = prisma,
  authenticate: RequestHandler = requireClerkSession as RequestHandler,
  resolveUser: ResolveUser = bootstrapUser,
) {
  const router = Router();
  const service = createFavouritesService(database);

  router.use(authenticate);

  async function userId(res: Response) {
    return (await resolveUser(res.locals.clerkUserId as string)).id;
  }

  const listingIdOf = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value) ?? "";

  router.get("/", async (_req, res) => {
    try {
      return res.json({ success: true, data: await service.list(await userId(res)) });
    } catch (error) {
      return sendListingError(res, error);
    }
  });

  router.post("/:listingId", async (req, res) => {
    try {
      const { created, favourite } = await service.add(
        await userId(res),
        listingIdOf(req.params.listingId),
      );
      return res.status(created ? 201 : 200).json({ success: true, data: favourite });
    } catch (error) {
      return sendListingError(res, error);
    }
  });

  router.delete("/:listingId", async (req, res) => {
    try {
      return res.json({
        success: true,
        data: await service.remove(await userId(res), listingIdOf(req.params.listingId)),
      });
    } catch (error) {
      return sendListingError(res, error);
    }
  });

  return router;
}

export default createFavouritesRouter();
