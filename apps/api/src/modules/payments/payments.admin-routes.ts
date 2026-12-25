import { Router } from "express";
import { prisma } from "../../core/db";
import { isUuid } from "../../core/uuid";
import { createRequireAdmin } from "../admin/admin.middleware";
import { requireClerkSession } from "../auth/auth.middleware";
import { sendError } from "../bookings/bookings.http";
import { BookingError } from "../bookings/bookings.service";
import { listRefunds, markRefunded } from "./payments.admin";

const router = Router();
router.use(requireClerkSession, createRequireAdmin(prisma));

router.get("/", async (_req, res) => {
  try {
    res.json({ success: true, data: await listRefunds() });
  } catch (error) {
    sendError(res, error);
  }
});

router.post("/:id/refunded", async (req, res) => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new BookingError(400, "VALIDATION_ERROR", "A valid ID is required.");
    await markRefunded(res.locals.adminUserId as string, id, req.body?.note);
    res.json({ success: true, data: null });
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
