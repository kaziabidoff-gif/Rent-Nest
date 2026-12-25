import { randomUUID } from "node:crypto";
import { MessageType } from "@prisma/client";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { r2Storage } from "../media/media.storage";
import { findOwnConversation } from "./messages.access";
import { assertNotBlocked } from "./messages.blocks";
import { deliver } from "./messages.deliver";
import { MessageError } from "./messages.errors";
import { assertMessageLimit } from "./messages.limits";
import { contactsOpen } from "./messages.open";
import { removePhotoData } from "./messages.photo-data";
import { serializeMessage } from "./messages.serialize";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function sendPhoto(
  user: BookingUser,
  conversationId: string,
  file: unknown,
  clientKey: string | null,
) {
  const { conversation } = await findOwnConversation(user, conversationId);
  const serialize = (message: Parameters<typeof serializeMessage>[0]) =>
    serializeMessage(message, user.id, { open: true, settled: true });
  if (clientKey) {
    const repeat = await prisma.message.findFirst({ where: { senderId: user.id, clientKey } });
    if (repeat) return serialize(repeat);
  }
  if (!(await contactsOpen(conversation)))
    throw new MessageError(
      409,
      "CONTACTS_CLOSED",
      "Photos can be sent after contacts are open, because a photo can show a number.",
    );
  await assertNotBlocked(conversation.guestId, conversation.hostId);
  await assertMessageLimit(user.id);
  if (!Buffer.isBuffer(file) || !file.length)
    throw new MessageError(400, "INVALID_PHOTO", "Send a JPG, PNG or WebP photo up to 5 MB.");
  if (!r2Storage.isConfigured())
    throw new MessageError(503, "PHOTOS_UNAVAILABLE", "Photo upload is not set up on this server.");
  const { body, format } = await removePhotoData(file);
  const photoKey = `chat/${conversationId}/${randomUUID()}.${format}`;
  await r2Storage.putObject(photoKey, body, `image/${format}`);
  const created = await prisma.$transaction((tx) =>
    deliver(tx, conversation, {
      senderId: user.id,
      type: MessageType.PHOTO,
      message: "Photo",
      photoKey,
      clientKey,
    }),
  );
  return serialize(created);
}
