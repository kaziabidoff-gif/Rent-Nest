import { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "../../core/db";
import { screenText } from "../../core/screen-text";
import type { BookingUser } from "../auth/auth.require-user";
import { isBlocked } from "./messages.blocks";
import { addToChat } from "./messages.deliver";
import { MessageError } from "./messages.errors";

/** One message to every confirmed guest of a session. Each gets it in their own chat with the host. */
export async function messageSessionGuests(
  user: BookingUser,
  sessionId: string,
  text: string,
  clientKey: string,
) {
  const session = await prisma.experienceSession.findFirst({
    where: { id: sessionId, listing: { provider: { userId: user.id } } },
    select: {
      listingId: true,
      bookings: {
        where: { status: BookingStatus.CONFIRMED },
        select: { customerId: true },
        distinct: ["customerId"],
      },
    },
  });
  if (!session) throw new MessageError(404, "SESSION_NOT_FOUND", "Session not found.");
  const screened = await screenText(user, "MESSAGE", text);
  let sent = 0;
  for (const { customerId } of session.bookings) {
    if (await isBlocked(customerId, user.id)) continue;
    try {
      await prisma.$transaction((tx) =>
        addToChat(
          tx,
          { guestId: customerId, hostId: user.id, listingId: session.listingId },
          {
            senderId: user.id,
            message: screened.text,
            // Sending twice with the same key finds these already there.
            eventKey: `b:${clientKey}:${customerId}`.slice(0, 80),
          },
        ),
      );
      sent++;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"))
        throw error;
    }
  }
  return { sent, guests: session.bookings.length, hidden: screened.hidden };
}
