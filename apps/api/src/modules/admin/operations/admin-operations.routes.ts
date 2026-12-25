import { UserRole } from "@prisma/client";
import { Router } from "express";
import type { AuthenticatedRequest } from "../../auth/auth.types";
import {
  requireBookingRole,
  requireBookingUser,
  type BookingUser,
} from "../../auth/auth.require-user";
import { AdminError } from "./admin-operations.errors";
import {
  createAdminAmenity,
  decideAdminListing,
  decideAdminReport,
  deleteAdminAmenity,
  getAdminSettingsStatus,
  listAdminBookings,
  listAdminContent,
  listAdminReports,
  listAdminTaxonomy,
} from "./admin-operations.service";

const router = Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pathId = (value: string | string[]) => (typeof value === "string" ? value : "");

function sendError(res: import("express").Response, error: unknown) {
  if (error instanceof AdminError)
    return res
      .status(error.status)
      .json({ success: false, error: { code: error.code, message: error.message } });
  if (error instanceof Error && "code" in error && error.code === "P2002")
    return res.status(409).json({
      success: false,
      error: { code: "DUPLICATE_VALUE", message: "That value already exists." },
    });
  if (error instanceof Error && "code" in error && error.code === "P2003")
    return res.status(409).json({
      success: false,
      error: { code: "VALUE_IN_USE", message: "This item is still in use." },
    });
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}

router.use(requireBookingUser, requireBookingRole(UserRole.ADMIN));

router.get("/bookings", async (_req, res) => {
  try {
    return res.json({ success: true, data: await listAdminBookings() });
  } catch (error) {
    return sendError(res, error);
  }
});
router.get("/reports", async (_req, res) => {
  try {
    return res.json({ success: true, data: await listAdminReports() });
  } catch (error) {
    return sendError(res, error);
  }
});
router.patch("/reports/:id", async (req: AuthenticatedRequest, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid report ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await decideAdminReport(
        (res.locals.bookingUser as BookingUser).id,
        id,
        req.body?.decision,
      ),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
router.get("/taxonomy", async (_req, res) => {
  try {
    return res.json({ success: true, data: await listAdminTaxonomy() });
  } catch (error) {
    return sendError(res, error);
  }
});
router.post("/amenities", async (req: AuthenticatedRequest, res) => {
  try {
    return res.status(201).json({
      success: true,
      data: await createAdminAmenity((res.locals.bookingUser as BookingUser).id, req.body?.name),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
router.delete("/amenities/:id", async (req: AuthenticatedRequest, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid amenity ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await deleteAdminAmenity((res.locals.bookingUser as BookingUser).id, id),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
router.get("/content", async (_req, res) => {
  try {
    return res.json({ success: true, data: await listAdminContent() });
  } catch (error) {
    return sendError(res, error);
  }
});
router.patch("/content/:id", async (req: AuthenticatedRequest, res) => {
  const id = pathId(req.params.id);
  if (!uuidPattern.test(id))
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "A valid listing ID is required." },
    });
  try {
    return res.json({
      success: true,
      data: await decideAdminListing(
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
router.get("/settings", async (_req, res) => {
  try {
    return res.json({ success: true, data: await getAdminSettingsStatus() });
  } catch (error) {
    return sendError(res, error);
  }
});

export default router;
