import { Router, type Response } from "express";
import { screenFields } from "../../core/screen-fields";
import { requireClerkSession } from "../auth/auth.middleware";
import { ListingServiceError, sendListingError } from "../../core/errors";
import {
  createShortTermListing,
  getProviderListing,
  listProviderListings,
  updateShortTermListing,
} from "./venues.service";
import { createExperience, updateExperience } from "../experiences/experiences.service";
import {
  parseCreateExperienceRequest,
  parseUpdateExperienceRequest,
} from "../experiences/experiences.validation";
import {
  isUuid,
  parseCreateShortTermRequest,
  parseUpdateShortTermRequest,
} from "./venues.validation";

/** Mounted at /api/v1/provider/listings. Every route requires a Clerk session. */
const router = Router();

router.use(requireClerkSession);
router.use(screenFields("LISTING", "title", "description"));

function clerkUserIdOf(res: Response): string {
  return res.locals.clerkUserId as string;
}

function listingIdFrom(value: unknown): string {
  // Invalid UUIDs get the same 404 as unknown IDs.
  if (!isUuid(value)) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
  return value;
}

router.get("/", async (_req, res) => {
  try {
    const listings = await listProviderListings(clerkUserIdOf(res));
    return res.status(200).json({ success: true, data: listings });
  } catch (error) {
    return sendListingError(res, error);
  }
});

router.post("/short-term", async (req, res) => {
  try {
    const { listing, status, coverPhotoUrl } = parseCreateShortTermRequest(req.body);
    const created = await createShortTermListing(
      clerkUserIdOf(res),
      listing,
      status,
      coverPhotoUrl,
    );
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    return sendListingError(res, error);
  }
});

router.post("/experience", async (req, res) => {
  try {
    const { experience, status, coverPhotoUrl } = parseCreateExperienceRequest(req.body);
    return res.status(201).json({
      success: true,
      data: await createExperience(clerkUserIdOf(res), experience, status, coverPhotoUrl),
    });
  } catch (error) {
    return sendListingError(res, error);
  }
});

router.patch("/:id/experience", async (req, res) => {
  try {
    const request = parseUpdateExperienceRequest(req.body);
    return res.status(200).json({
      success: true,
      data: await updateExperience(clerkUserIdOf(res), listingIdFrom(req.params.id), request),
    });
  } catch (error) {
    return sendListingError(res, error);
  }
});

router.get("/:id", async (req, res) => {
  try {
    const listing = await getProviderListing(clerkUserIdOf(res), listingIdFrom(req.params.id));
    return res.status(200).json({ success: true, data: listing });
  } catch (error) {
    return sendListingError(res, error);
  }
});

router.patch("/:id", async (req, res) => {
  try {
    const listingId = listingIdFrom(req.params.id);
    const request = parseUpdateShortTermRequest(req.body);
    const updated = await updateShortTermListing(clerkUserIdOf(res), listingId, request);
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return sendListingError(res, error);
  }
});

export default router;
