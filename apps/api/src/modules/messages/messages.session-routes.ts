import { Router } from "express";
import { isUuid } from "../../core/uuid";
import { requireBookingUser, type BookingUser } from "../auth/auth.require-user";
import { messageSessionGuests } from "./messages.broadcast";
import { MessageError, sendMessageError } from "./messages.errors";
import { readClientKey, readMessageText } from "./messages.validation";

/** Mounted under /provider/sessions, next to the other session actions. */
const router = Router();

router.post("/:sessionId/messages", requireBookingUser, async (req, res) => {
  try {
    const sessionId = String(req.params.sessionId);
    const clientKey = readClientKey(req.body?.clientKey);
    if (!isUuid(sessionId) || !clientKey)
      throw new MessageError(400, "VALIDATION_ERROR", "A session and a clientKey are required.");
    const user = res.locals.bookingUser as BookingUser;
    const text = readMessageText(req.body?.text);
    res
      .status(201)
      .json({ success: true, data: await messageSessionGuests(user, sessionId, text, clientKey) });
  } catch (error) {
    sendMessageError(res, error);
  }
});

export default router;
