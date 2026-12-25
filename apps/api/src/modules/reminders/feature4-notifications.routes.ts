// Feature 4: Notifications, Calendar & Reminders (Maisha)
import { Router, type Request, type RequestHandler, type Response } from "express";
import { prisma } from "../../core/db";
import { rateLimit } from "../../core/rate-limit";
import { requireClerkSession } from "../auth/middleware";
import { bootstrapUser } from "../auth/user-service";
import { sendFeature4Error } from "./feature4-notifications.errors";
import {
  createFeature4Service,
  startReminderScheduler,
  type Feature4Service,
  type Feature4User,
} from "./feature4-notifications.service";

type Options = {
  service?: Feature4Service;
  authenticate?: RequestHandler;
  resolveUser?: (clerkUserId: string) => Promise<Feature4User>;
  createsPerMinute?: number;
  emailsPerMinute?: number;
};

/**
 * Mounted at /api. Sign-in is checked per route, not with router.use, because this router shares its
 * prefix with public routes such as /api/chat.
 */
export function createFeature4Router({
  service = createFeature4Service({ db: prisma }),
  authenticate = requireClerkSession as RequestHandler,
  resolveUser = bootstrapUser,
  createsPerMinute = 20,
  emailsPerMinute = 5,
}: Options = {}) {
  const router = Router();

  const handle =
    (status: number, action: (user: Feature4User, req: Request) => Promise<unknown>) =>
    async (req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        const user = await resolveUser(res.locals.clerkUserId as string);
        return res.status(status).json({ success: true, data: await action(user, req) });
      } catch (error) {
        return sendFeature4Error(res, error);
      }
    };
  const id = (req: Request) => String(req.params.id);

  router.get(
    "/notifications",
    authenticate,
    handle(200, (user) => service.listNotifications(user)),
  );
  router.post(
    "/notifications/read-all",
    authenticate,
    handle(200, (user) => service.markAllNotificationsRead(user)),
  );
  router.patch(
    "/notifications/:id/read",
    authenticate,
    handle(200, (user, req) => service.markNotificationRead(user, id(req))),
  );

  router.get(
    "/reminders",
    authenticate,
    handle(200, (user) => service.listReminders(user)),
  );
  router.post(
    "/reminders",
    rateLimit({ windowMs: 60_000, max: createsPerMinute }),
    authenticate,
    handle(201, (user, req) => service.createReminder(user, req.body)),
  );
  router.delete(
    "/reminders/:id",
    authenticate,
    handle(200, (user, req) => service.deleteReminder(user, id(req))),
  );
  router.post(
    "/reminders/:id/send-email",
    rateLimit({ windowMs: 60_000, max: emailsPerMinute }),
    authenticate,
    handle(200, (user, req) => service.sendTestEmail(user, id(req))),
  );

  return router;
}

const service = createFeature4Service({ db: prisma });
// Started here so server.ts stays untouched. Node sets NODE_TEST_CONTEXT in test runs, which must not touch the database.
if (!process.env.NODE_TEST_CONTEXT) startReminderScheduler(service);

export default createFeature4Router({ service });
