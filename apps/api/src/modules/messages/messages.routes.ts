import express, { Router, type Request, type Response } from "express";
import { UserRole } from "@prisma/client";
import { isUuid } from "../../core/uuid";
import { requireBookingUser, type BookingUser } from "../auth/auth.require-user";
import { generationLimit } from "../listings/listings.generation-limit";
import { requestShare, answerShare } from "./messages.contacts";
import { getConversation, listMessages, markRead } from "./messages.conversation";
import { MessageError, sendMessageError } from "./messages.errors";
import { listConversations, unreadCounts } from "./messages.inbox";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, sendPhoto } from "./messages.photos";
import { deleteSavedReply, listSavedReplies, saveReply, suggestReply } from "./messages.replies";
import { blockOtherPerson, reportConversation } from "./messages.safety";
import { sendMessage, startConversation } from "./messages.send";
import { readClientKey, readMessageText } from "./messages.validation";

const router = Router();
router.use(requireBookingUser);

router.param("id", (_req, res, next, id) =>
  isUuid(id)
    ? next()
    : sendMessageError(res, new MessageError(400, "VALIDATION_ERROR", "A valid ID is required.")),
);

/** Runs one handler and wraps its result, so each route below is only what it does. */
function answer(work: (user: BookingUser, req: Request) => Promise<unknown>, status = 200) {
  return async (req: Request, res: Response) => {
    try {
      const user = res.locals.bookingUser as BookingUser;
      res.status(status).json({ success: true, data: (await work(user, req)) ?? null });
    } catch (error) {
      sendMessageError(res, error);
    }
  };
}
const idOf = (req: Request) => String(req.params.id);

router.get(
  "/",
  answer((user, req) =>
    listConversations(user.id, {
      side: req.query.side === "guest" || req.query.side === "host" ? req.query.side : undefined,
      unreadOnly: req.query.unread === "1",
      search: typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : undefined,
    }),
  ),
);

router.post(
  "/",
  answer((user, req) => {
    const { listingId, text, clientKey } = req.body ?? {};
    if (!isUuid(listingId))
      throw new MessageError(400, "VALIDATION_ERROR", "A valid listingId is required.");
    return startConversation(user, listingId, {
      text: readMessageText(text),
      clientKey: readClientKey(clientKey),
    });
  }, 201),
);

router.get(
  "/unread-count",
  answer((user) => unreadCounts(user.id)),
);

router.get(
  "/saved-replies",
  answer((user) => listSavedReplies(user.id)),
);
router.post(
  "/saved-replies",
  answer((user, req) => saveReply(user, req.body?.text), 201),
);
router.delete(
  "/saved-replies/:id",
  answer((user, req) => deleteSavedReply(user.id, idOf(req))),
);

router.get(
  "/:id",
  answer((user, req) => getConversation(user, idOf(req))),
);
router.get(
  "/:id/messages",
  answer((user, req) => listMessages(user, idOf(req))),
);
router.post(
  "/:id/messages",
  answer(
    (user, req) =>
      sendMessage(user, idOf(req), {
        text: readMessageText(req.body?.text),
        clientKey: readClientKey(req.body?.clientKey),
      }),
    201,
  ),
);
router.post(
  "/:id/photos",
  express.raw({ type: PHOTO_TYPES, limit: MAX_PHOTO_BYTES }),
  answer(
    (user, req) => sendPhoto(user, idOf(req), req.body, readClientKey(req.get("Idempotency-Key"))),
    201,
  ),
);
router.post(
  "/:id/read",
  answer((user, req) => markRead(user, idOf(req))),
);
router.post(
  "/:id/contact-share",
  answer((user, req) => requestShare(user, idOf(req), req.body?.phone), 201),
);
router.post(
  "/:id/contact-share/answer",
  answer((user, req) => answerShare(user, idOf(req), req.body?.accept === true, req.body?.phone)),
);
router.post(
  "/:id/reports",
  answer((user, req) => reportConversation(user, idOf(req), req.body?.reason), 201),
);
router.post(
  "/:id/block",
  answer((user, req) => blockOtherPerson(user, idOf(req), true)),
);
router.delete(
  "/:id/block",
  answer((user, req) => blockOtherPerson(user, idOf(req), false)),
);
router.post(
  "/:id/reply-suggestion",
  generationLimit,
  answer((user, req) => {
    if (!user.roles.includes(UserRole.PROVIDER))
      throw new MessageError(403, "FORBIDDEN", "Only a host can write a reply with AI.");
    return suggestReply(user, idOf(req));
  }),
);

export default router;
