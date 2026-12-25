import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { findOwnConversation } from "./messages.access";
import { setBlock } from "./messages.blocks";
import { MessageError } from "./messages.errors";

export async function reportConversation(user: BookingUser, id: string, reason: unknown) {
  await findOwnConversation(user, id);
  const text = typeof reason === "string" ? reason.trim() : "";
  if (text.length < 5 || text.length > 500)
    throw new MessageError(400, "VALIDATION_ERROR", "Say what is wrong in 5 to 500 characters.");
  const already = await prisma.conversationReport.findFirst({
    where: { conversationId: id, reporterId: user.id, status: "OPEN" },
  });
  if (!already)
    await prisma.conversationReport.create({
      data: { conversationId: id, reporterId: user.id, reason: text },
    });
}

export async function blockOtherPerson(user: BookingUser, id: string, blocked: boolean) {
  const { conversation, side } = await findOwnConversation(user, id);
  await setBlock(user.id, side === "guest" ? conversation.hostId : conversation.guestId, blocked);
}
