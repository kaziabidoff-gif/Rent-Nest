import { ListingStatus, ListingType, NotificationType } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { createResendMailer, type Mailer } from "../notifications/reminders.email";
import { webUrl } from "../payments/payments.gateway";

export const ASK_AFTER_DAYS = 30;
export const HIDE_AFTER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const QUESTION = "Is it still available?";

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

const askedSelect = {
  id: true,
  title: true,
  provider: {
    select: {
      userId: true,
      user: { select: { email: true, isActive: true, notificationPreference: true } },
    },
  },
};

async function emailQuestion(
  mailer: Mailer,
  to: string,
  title: string,
  message: string,
  key: string,
) {
  if (!mailer.configured()) return;
  const link = `${webUrl()}/host/listings`;
  try {
    await mailer.send({
      to,
      subject: `${QUESTION} ${title}`,
      text: `${message} Answer here: ${link}`,
      html: `<p><a href="${link}">Answer in your host dashboard</a> within ${HIDE_AFTER_DAYS} days, or your home is hidden from search.</p>`,
      idempotencyKey: key,
    });
  } catch (error) {
    console.error("[listings] availability email not sent", error);
  }
}

/** Asks owners of homes nobody has confirmed for a month. */
async function askOwners(database: PrismaClient, mailer: Mailer, now: Date) {
  const due = {
    listingType: ListingType.LONG_TERM,
    status: ListingStatus.PUBLISHED,
    availabilityAskedAt: null,
    availabilityConfirmedAt: { lte: daysBefore(now, ASK_AFTER_DAYS) },
  };
  for (const home of await database.listing.findMany({ where: due, select: askedSelect })) {
    const message = `Confirm ${home.title} within ${HIDE_AFTER_DAYS} days, or it is hidden from search.`;
    const asked = await database.$transaction(async (transaction) => {
      // The same condition again, so two servers cannot both ask.
      const { count } = await transaction.listing.updateMany({
        where: { ...due, id: home.id },
        data: { availabilityAskedAt: now },
      });
      if (count)
        await transaction.notification.create({
          data: {
            userId: home.provider.userId,
            title: QUESTION,
            message,
            notificationType: NotificationType.LISTING,
            relatedEntityType: "LISTING_AVAILABILITY",
            relatedEntityId: home.id,
          },
        });
      return count > 0;
    });
    const owner = home.provider.user;
    if (asked && owner.isActive && owner.notificationPreference?.emailEnabled !== false)
      await emailQuestion(
        mailer,
        owner.email,
        home.title,
        message,
        `availability-${home.id}-${now.toISOString().slice(0, 10)}`,
      );
  }
}

/** Takes homes out of search when the question has gone unanswered for a week. */
async function hideUnanswered(database: PrismaClient, now: Date) {
  const overdue = {
    listingType: ListingType.LONG_TERM,
    status: ListingStatus.PUBLISHED,
    availabilityAskedAt: { lte: daysBefore(now, HIDE_AFTER_DAYS) },
  };
  for (const home of await database.listing.findMany({ where: overdue, select: askedSelect }))
    await database.$transaction(async (transaction) => {
      const { count } = await transaction.listing.updateMany({
        where: { ...overdue, id: home.id },
        data: { status: ListingStatus.UNCONFIRMED },
      });
      if (count)
        await transaction.notification.create({
          data: {
            userId: home.provider.userId,
            title: "Your home is hidden from search",
            message: `${home.title} was not confirmed. Mark it as still available to show it again.`,
            notificationType: NotificationType.LISTING,
            relatedEntityType: "LISTING_AVAILABILITY",
            relatedEntityId: home.id,
          },
        });
    });
}

export async function runAvailabilityChecks(
  database: PrismaClient = prisma,
  mailer: Mailer = createResendMailer(),
  now = new Date(),
) {
  await hideUnanswered(database, now);
  await askOwners(database, mailer, now);
}
