import { prisma } from "../../core/db";
import { createResendMailer, type Mailer } from "../notifications/reminders.email";
import { webUrl } from "../payments/payments.gateway";

const UNREAD_MS = 10 * 60_000;

const recipient = {
  select: { email: true, isActive: true, notificationPreference: true },
} as const;

/** No message text and no names: an email can be read by others. */
function unreadEmail(to: string, path: string) {
  const link = `${webUrl()}${path}`;
  const text = `You have a new message on Rent & Nest. Read it here: ${link}`;
  return {
    to,
    subject: "You have a new message on Rent & Nest",
    text,
    html: `<p>You have a new message on Rent &amp; Nest.</p><p><a href="${link}">Open your inbox</a></p>`,
  };
}

/** One email per side until that person opens the chat again. */
export async function sendUnreadEmails(mailer: Mailer = createResendMailer(), now = new Date()) {
  if (!mailer.configured()) return;
  const before = new Date(now.getTime() - UNREAD_MS);
  for (const side of ["guest", "host"] as const) {
    const waiting = await prisma.conversation.findMany({
      where: { [`${side}UnreadSince`]: { lt: before }, [`${side}EmailedAt`]: null },
      select: { id: true, guest: recipient, host: recipient },
      take: 50,
    });
    for (const row of waiting) {
      // Claimed first, so two servers or a slow send cannot email twice.
      const claimed = await prisma.conversation.updateMany({
        where: { id: row.id, [`${side}EmailedAt`]: null },
        data: { [`${side}EmailedAt`]: now },
      });
      const person = row[side];
      if (!claimed.count || !person.isActive) continue;
      if (person.notificationPreference?.emailEnabled === false) continue;
      const path = `${side === "guest" ? "/dashboard" : "/host"}/inbox/${row.id}`;
      try {
        await mailer.send(unreadEmail(person.email, path));
      } catch (error) {
        console.error(
          "Unread message email failed",
          error instanceof Error ? error.message : error,
        );
      }
    }
  }
}
