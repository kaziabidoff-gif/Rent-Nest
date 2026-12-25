import { Router } from "express";
import { prisma } from "../../core/db";
import { isUuid } from "../../core/uuid";
import { createRequireAdmin } from "../admin/admin.middleware";
import { requireClerkSession } from "../auth/auth.middleware";
import {
  closeReport,
  listRepeatSenders,
  listReports,
  readReportedConversation,
} from "./messages.admin";
import { MessageError, sendMessageError } from "./messages.errors";

const router = Router();
router.use(requireClerkSession, createRequireAdmin(prisma));

router.param("id", (_req, res, next, id) =>
  isUuid(id)
    ? next()
    : sendMessageError(res, new MessageError(400, "VALIDATION_ERROR", "A valid ID is required.")),
);

router.get("/reports", async (_req, res) => {
  try {
    res.json({ success: true, data: await listReports() });
  } catch (error) {
    sendMessageError(res, error);
  }
});

router.patch("/reports/:id", async (req, res) => {
  try {
    await closeReport(res.locals.adminUserId as string, String(req.params.id));
    res.json({ success: true, data: null });
  } catch (error) {
    sendMessageError(res, error);
  }
});

router.get("/repeat-senders", async (_req, res) => {
  try {
    res.json({ success: true, data: await listRepeatSenders() });
  } catch (error) {
    sendMessageError(res, error);
  }
});

router.get("/:id", async (req, res) => {
  try {
    const adminId = res.locals.adminUserId as string;
    res.json({
      success: true,
      data: await readReportedConversation(adminId, String(req.params.id)),
    });
  } catch (error) {
    sendMessageError(res, error);
  }
});

export default router;
