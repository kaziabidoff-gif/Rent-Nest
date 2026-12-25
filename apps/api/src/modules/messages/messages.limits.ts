import { prisma } from "../../core/db";
import { MessageError } from "./messages.errors";

export const NEW_CONVERSATIONS_PER_DAY = 10;
export const MESSAGES_PER_WINDOW = 30;
const WINDOW_MS = 5 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** Counted in the database, so the limit holds across restarts. Broadcasts and automatic posts do not count. */
export async function assertMessageLimit(senderId: string) {
  const sent = await prisma.message.count({
    where: { senderId, eventKey: null, createdAt: { gt: new Date(Date.now() - WINDOW_MS) } },
  });
  if (sent >= MESSAGES_PER_WINDOW)
    throw new MessageError(
      429,
      "MESSAGE_LIMIT",
      "You have sent a lot of messages. Please wait a few minutes and try again.",
    );
}

export async function assertNewConversationLimit(guestId: string) {
  const started = await prisma.conversation.count({
    where: { guestId, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
  });
  if (started >= NEW_CONVERSATIONS_PER_DAY)
    throw new MessageError(
      429,
      "CONVERSATION_LIMIT",
      "You have started several new chats today. Please try again tomorrow.",
    );
}
