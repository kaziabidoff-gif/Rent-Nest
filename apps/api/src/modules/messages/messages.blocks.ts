import { prisma } from "../../core/db";
import { MessageError } from "./messages.errors";

export async function isBlocked(firstId: string, secondId: string) {
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: firstId, blockedId: secondId },
        { blockerId: secondId, blockedId: firstId },
      ],
    },
  });
  return block !== null;
}

/** The same words for both people, so a blocked person cannot tell who blocked whom. */
export async function assertNotBlocked(firstId: string, secondId: string) {
  if (await isBlocked(firstId, secondId))
    throw new MessageError(403, "CANNOT_SEND", "You can't send messages in this chat.");
}

export async function setBlock(blockerId: string, blockedId: string, blocked: boolean) {
  if (blocked)
    await prisma.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      create: { blockerId, blockedId },
      update: {},
    });
  else await prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });
}
