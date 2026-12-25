import { UserRole } from "@prisma/client";
import { Router } from "express";
import { screenFields } from "../../core/screen-fields";
import type { AuthenticatedRequest } from "../auth/auth.types";
import {
  requireBookingRole,
  requireBookingUser,
  type BookingUser,
} from "../auth/auth.require-user";
import {
  ReviewError,
  createReview,
  decideReviewModeration,
  deleteReview,
  editReview,
  getHostRating,
  getListingReviews,
  getReviewEligibility,
  listMyReviews,
  listReviewModerationQueue,
  reportReview,
} from "./reviews.service";
import { parseReviewSort } from "./reviews.rules";

const publicRouter = Router();
const router = Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pathId = (value: string | string[]) => (typeof value === "string" ? value : "");

function sendError(res: import("express").Response, error: unknown) {
  if (error instanceof ReviewError)
    return res
      .status(error.status)
      .json({ success: false, error: { code: error.code, message: error.message } });
  if (error instanceof Error && "code" in error && error.code === "P2002")
    return res.status(409).json({
      success: false,
      error: {
        code: "DUPLICATE_REVIEW",
        message: "This review or report has already been submitted.",
      },
    });
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}

publicRouter.get("/listings/:listingId/reviews", async (req, res) => {
  const listingId = pathId(req.params.listingId);
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const limit =
    typeof req.query.limit === "string" && /^\d{1,2}$/.test(req.query.limit)
      ? Math.min(Number(req.query.limit), 50)
      : 10;
  const sort = parseReviewSort(req.query.sort);
  if (!uuidPattern.test(listingId) || (cursor !== undefined && !uuidPattern.test(cursor)))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Valid listing and cursor IDs are required." },
    });
  if (!sort)
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Sort must be newest, oldest, highest, or lowest.",
      },
    });
  try {
    return res.json({
      success: true,
      data: await getListingReviews(listingId, cursor, limit, sort),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.use(requireBookingUser);
router.use(screenFields("REVIEW", "comment"));

router.get("/eligibility", requireBookingRole(UserRole.CUSTOMER), async (req, res) => {
  const listingId = typeof req.query.listingId === "string" ? req.query.listingId : "";
  if (!uuidPattern.test(listingId))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid listingId is required." },
    });
  try {
    return res.json({
      success: true,
      data: await getReviewEligibility(res.locals.bookingUser as BookingUser, listingId),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/host-rating", async (_req, res) => {
  try {
    const user = res.locals.bookingUser as BookingUser;
    return res.json({ success: true, data: await getHostRating(user.id) });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/mine", async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listMyReviews(res.locals.bookingUser as BookingUser),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/moderation", async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listReviewModerationQueue(res.locals.bookingUser as BookingUser),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.post("/", async (req, res) => {
  const { bookingId, visitId, rating, comment } = req.body ?? {};
  const isId = (value: unknown) => typeof value === "string" && uuidPattern.test(value);
  if (!isId(bookingId) && !isId(visitId))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid bookingId or visitId is required." },
    });
  try {
    return res.status(201).json({
      success: true,
      data: await createReview(res.locals.bookingUser as BookingUser, {
        ...(isId(visitId) ? { visitId } : { bookingId }),
        rating,
        comment,
      }),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.patch("/:id/moderation", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid review ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await decideReviewModeration(
        res.locals.bookingUser as BookingUser,
        id,
        req.body?.decision,
        req.body?.reason,
      ),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/:id", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid review ID is required." },
    });
  try {
    const data = await listMyReviews(res.locals.bookingUser as BookingUser);
    const review = data.find((entry) => entry.id === id);
    return review
      ? res.json({ success: true, data: review })
      : res.status(404).json({
          success: false,
          error: { code: "REVIEW_NOT_FOUND", message: "Review not found." },
        });
  } catch (error) {
    return sendError(res, error);
  }
});

router.patch("/:id", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid review ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await editReview(
        res.locals.bookingUser as BookingUser,
        id,
        req.body?.rating,
        req.body?.comment,
      ),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.delete("/:id", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid review ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await deleteReview(res.locals.bookingUser as BookingUser, id),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.post("/:id/reports", async (req, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid review ID is required." },
    });
  try {
    return res.status(201).json({
      success: true,
      data: await reportReview(res.locals.bookingUser as BookingUser, id, req.body?.reason),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

export { publicRouter as publicReviewRouter };
export default router;
