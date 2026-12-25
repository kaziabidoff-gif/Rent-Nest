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
  checkVisitAvailability,
  createVisit,
  customerVisitAction,
  getVisit,
  listVisits,
  providerVisitAction,
  VisitError,
} from "./visits.service";

const router = Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function sendError(res: import("express").Response, error: unknown) {
  if (error instanceof VisitError)
    return res
      .status(error.status)
      .json({ success: false, error: { code: error.code, message: error.message } });
  if (error instanceof Error && "code" in error && error.code === "P2002")
    return res.status(409).json({
      success: false,
      error: { code: "REQUEST_CONFLICT", message: "This visit request was already submitted." },
    });
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}
function parseDate(value: unknown) {
  return typeof value === "string" && value.length < 40 && !Number.isNaN(Date.parse(value))
    ? new Date(value)
    : null;
}
function pathId(value: string | string[]) {
  return typeof value === "string" ? value : "";
}
function validMessage(value: unknown) {
  return value === undefined || (typeof value === "string" && value.length <= 1000);
}
function providerOnly(
  _req: AuthenticatedRequest,
  res: import("express").Response,
  next: import("express").NextFunction,
) {
  const user = res.locals.bookingUser as BookingUser | undefined;
  if (
    !user?.roles.includes(UserRole.PROVIDER) ||
    user.providerProfile?.verificationStatus !== "VERIFIED"
  )
    return res.status(403).json({
      success: false,
      error: { code: "FORBIDDEN", message: "A verified provider account is required." },
    });
  return next();
}

router.get("/availability", async (req, res) => {
  const listingId = req.query.listingId;
  const scheduledAt = parseDate(req.query.scheduledAt);
  if (typeof listingId !== "string" || !uuidPattern.test(listingId) || !scheduledAt)
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "A valid listingId and scheduledAt are required.",
      },
    });
  try {
    return res.json({ success: true, data: await checkVisitAvailability(listingId, scheduledAt) });
  } catch (error) {
    return sendError(res, error);
  }
});

router.use(requireBookingUser);
router.use(screenFields("VISIT_NOTE", "notes", "message"));

router.post("/", requireBookingRole(UserRole.CUSTOMER), async (req, res) => {
  const { listingId, inquiryId, scheduledAt: rawScheduledAt, notes } = req.body ?? {};
  const scheduledAt = parseDate(rawScheduledAt);
  const requestKey = req.get("Idempotency-Key") ?? undefined;
  if (
    typeof listingId !== "string" ||
    !uuidPattern.test(listingId) ||
    (inquiryId !== undefined && (typeof inquiryId !== "string" || !uuidPattern.test(inquiryId))) ||
    !scheduledAt ||
    (notes !== undefined && (typeof notes !== "string" || notes.length > 1000)) ||
    (requestKey !== undefined && !/^[\w-]{8,40}$/.test(requestKey))
  )
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          "A valid listingId, optional inquiryId, scheduledAt, request key, and notes up to 1000 characters are required.",
      },
    });
  try {
    return res.status(201).json({
      success: true,
      data: await createVisit(res.locals.bookingUser as BookingUser, {
        listingId,
        inquiryId,
        scheduledAt,
        notes: typeof notes === "string" ? notes.trim() || undefined : undefined,
        requestKey,
      }),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/provider", providerOnly, async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listVisits(res.locals.bookingUser as BookingUser, true),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
router.get("/", async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listVisits(res.locals.bookingUser as BookingUser),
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
      error: { code: "VALIDATION_ERROR", message: "A valid visit ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await getVisit(res.locals.bookingUser as BookingUser, id),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

async function customerAction(
  req: AuthenticatedRequest,
  res: import("express").Response,
  action: "request-reschedule" | "request-cancellation" | "accept-proposal" | "reject-proposal",
) {
  const id = pathId(req.params.id);
  const proposedAt =
    req.body?.proposedAt === undefined ? undefined : parseDate(req.body.proposedAt);
  const message = req.body?.message;
  if (
    !uuidPattern.test(id) ||
    (req.body?.proposedAt !== undefined && !proposedAt) ||
    !validMessage(message)
  )
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Visit ID, proposedAt and message are invalid.",
      },
    });
  try {
    return res.json({
      success: true,
      data: await customerVisitAction(res.locals.bookingUser as BookingUser, id, action, {
        proposedAt: proposedAt ?? undefined,
        message,
      }),
    });
  } catch (error) {
    return sendError(res, error);
  }
}
router.post("/:id/request-reschedule", (req, res) =>
  customerAction(req, res, "request-reschedule"),
);
router.post("/:id/request-cancellation", (req, res) =>
  customerAction(req, res, "request-cancellation"),
);
router.post("/:id/accept-proposal", (req, res) => customerAction(req, res, "accept-proposal"));
router.post("/:id/reject-proposal", (req, res) => customerAction(req, res, "reject-proposal"));

async function providerAction(
  req: AuthenticatedRequest,
  res: import("express").Response,
  action:
    "approve" | "reject" | "propose" | "complete" | "approve-cancellation" | "reject-cancellation",
) {
  const id = pathId(req.params.id);
  const proposedAt =
    req.body?.proposedAt === undefined ? undefined : parseDate(req.body.proposedAt);
  const message = req.body?.message;
  if (
    !uuidPattern.test(id) ||
    (req.body?.proposedAt !== undefined && !proposedAt) ||
    !validMessage(message)
  )
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Visit ID, proposedAt and message are invalid.",
      },
    });
  try {
    return res.json({
      success: true,
      data: await providerVisitAction(res.locals.bookingUser as BookingUser, id, action, {
        proposedAt: proposedAt ?? undefined,
        message,
      }),
    });
  } catch (error) {
    return sendError(res, error);
  }
}
router.post("/provider/:id/approve", providerOnly, (req, res) =>
  providerAction(req, res, "approve"),
);
router.post("/provider/:id/reject", providerOnly, (req, res) => providerAction(req, res, "reject"));
router.post("/provider/:id/propose", providerOnly, (req, res) =>
  providerAction(req, res, "propose"),
);
router.post("/provider/:id/complete", providerOnly, (req, res) =>
  providerAction(req, res, "complete"),
);
router.post("/provider/:id/cancellation/approve", providerOnly, (req, res) =>
  providerAction(req, res, "approve-cancellation"),
);
router.post("/provider/:id/cancellation/reject", providerOnly, (req, res) =>
  providerAction(req, res, "reject-cancellation"),
);

export default router;
