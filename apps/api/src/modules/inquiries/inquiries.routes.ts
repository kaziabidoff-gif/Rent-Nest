import { UserRole } from "@prisma/client";
import { Router } from "express";
import type { AuthenticatedRequest } from "../auth/auth.types";
import {
  requireBookingRole,
  requireBookingUser,
  type BookingUser,
} from "../auth/auth.require-user";
import {
  createInquiry,
  getInquiry,
  InquiryError,
  listInquiries,
  sendInquiryMessage,
  updateInquiryStatus,
} from "./inquiries.service";
import { MessageError } from "../messages/messages.errors";

const router = Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function sendError(res: import("express").Response, error: unknown) {
  if (error instanceof InquiryError || error instanceof MessageError)
    return res
      .status(error.status)
      .json({ success: false, error: { code: error.code, message: error.message } });
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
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
function validMessage(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 5000;
}
function pathId(value: string | string[]) {
  return typeof value === "string" ? value : "";
}

router.use(requireBookingUser);

router.post("/", requireBookingRole(UserRole.CUSTOMER), async (req, res) => {
  const { listingId, message } = req.body ?? {};
  if (typeof listingId !== "string" || !uuidPattern.test(listingId) || !validMessage(message))
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "A valid listingId and message of 1–5000 characters are required.",
      },
    });
  try {
    return res.status(201).json({
      success: true,
      data: await createInquiry(res.locals.bookingUser as BookingUser, listingId, message.trim()),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/provider", providerOnly, async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listInquiries(res.locals.bookingUser as BookingUser, true),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/", async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await listInquiries(res.locals.bookingUser as BookingUser),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.get("/:id", async (req, res) => {
  if (!uuidPattern.test(req.params.id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid inquiry ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await getInquiry(res.locals.bookingUser as BookingUser, req.params.id),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.post("/:id/messages", async (req, res) => {
  if (!uuidPattern.test(req.params.id) || !validMessage(req.body?.message))
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "A valid inquiry ID and message of 1–5000 characters are required.",
      },
    });
  try {
    return res.status(201).json({
      success: true,
      data: await sendInquiryMessage(
        res.locals.bookingUser as BookingUser,
        req.params.id,
        req.body.message.trim(),
      ),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

router.patch("/provider/:id/status", providerOnly, async (req, res) => {
  const id = pathId(req.params.id);
  const status = req.body?.status;
  if (!uuidPattern.test(id) || (status !== "RESPONDED" && status !== "CLOSED"))
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "A valid inquiry ID and status (RESPONDED or CLOSED) are required.",
      },
    });
  try {
    return res.json({
      success: true,
      data: await updateInquiryStatus(res.locals.bookingUser as BookingUser, id, status),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

export default router;
