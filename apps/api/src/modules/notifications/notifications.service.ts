import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { isUuid } from "../../core/uuid";
import { ListingServiceError } from "../../core/errors";
import { withPaths } from "./notifications.links";

export const MAX_NOTIFICATIONS_RETURNED = 50;

/** The caller's own notifications. The user ID always comes from the verified session, never the request. */
export function createNotificationsService(database: PrismaClient = prisma) {
  return {
    async list(userId: string) {
      const [notifications, unread] = await Promise.all([
        database.notification.findMany({
          where: { userId },
          select: {
            id: true,
            title: true,
            message: true,
            notificationType: true,
            relatedEntityType: true,
            relatedEntityId: true,
            isRead: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: MAX_NOTIFICATIONS_RETURNED,
        }),
        database.notification.count({ where: { userId, isRead: false } }),
      ]);
      return { notifications: await withPaths(database, userId, notifications), unread };
    },

    async markRead(userId: string, notificationId: string) {
      // updateMany scoped by userId: another user's notification looks exactly like a missing one.
      const { count } = isUuid(notificationId)
        ? await database.notification.updateMany({
            where: { id: notificationId, userId },
            data: { isRead: true },
          })
        : { count: 0 };
      if (!count)
        throw new ListingServiceError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
      return { id: notificationId, isRead: true };
    },

    async markAllRead(userId: string) {
      const { count } = await database.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true },
      });
      return { updated: count };
    },
  };
}
