// Feature 4: Notifications, Calendar & Reminders (Maisha)
import {
  BookingStatus,
  NotificationType,
  RentalAgreementStatus,
  VisitStatus,
  type PrismaClient,
  type Reminder,
} from "@prisma/client";
import {
  addMonths,
  dateKeyOf,
  datesOfMonth,
  instantFor,
  monthKeyOf,
} from "../availability/dhaka-time";
import { createNotificationsService } from "../notifications/service";
import { emailNotConfigured, Feature4Error, isMissingTable } from "./feature4-notifications.errors";
import {
  createResendMailer,
  formatReminderEmail,
  type EmailKind,
  type Mailer,
} from "./feature4-notifications.resend";
import {
  parseCreateReminder,
  parseReminderId,
  type ReminderTypeName,
} from "./feature4-notifications.validation";

export type Feature4User = { id: string; email: string; firstName: string };
export type EmailOutcome = { status: "off" | "sent" | "failed"; code?: string; message?: string };
export type ScheduleItem = {
  id: string;
  type: Exclude<ReminderTypeName, "CUSTOM">;
  title: string;
  at: Date;
  allDay: boolean;
  status: string;
  viewer: "customer" | "host";
  amount?: string;
  currency?: string;
};

const MAX_ACTIVE_REMINDERS = 100;
const KEEP_PAST_MS = 30 * 86_400_000;
const BATCH = 50;
const MAX_EMAIL_ATTEMPTS = 3;
// After a long outage, a day-old reminder email would only confuse people. The in-app alert is still created.
const EMAIL_WINDOW_MS = 86_400_000;

const serialize = (row: Reminder) => ({
  id: row.id,
  type: row.reminderType,
  title: row.title,
  notes: row.notes,
  remindAt: row.remindAt,
  emailEnabled: row.emailEnabled,
  notifiedAt: row.notifiedAt,
  emailedAt: row.emailedAt,
  createdAt: row.createdAt,
});

type Lease = { startDate: Date; endDate: Date | null; rentDueDay: number };

/** Next rent date as a Dhaka date key (today counts), or null when the lease has no more due dates. */
export function nextRentDue(
  { startDate, endDate, rentDueDay }: Lease,
  now = new Date(),
): string | null {
  // DATE columns arrive as midnight UTC, so the UTC date is the stored date.
  const start = startDate.toISOString().slice(0, 10);
  const end = endDate?.toISOString().slice(0, 10);
  const today = dateKeyOf(now);
  const from = start > today ? start : today;
  for (let offset = 0; offset < 2; offset += 1) {
    const days = datesOfMonth(addMonths(monthKeyOf(from), offset));
    // Day 31 falls on the last day of shorter months.
    const due = days[Math.min(Math.max(rentDueDay, 1), days.length) - 1]!;
    if (due >= from) return end && due > end ? null : due;
  }
  return null;
}

export function createFeature4Service({
  db,
  mailer = createResendMailer(),
  clock = () => new Date(),
}: {
  db: PrismaClient;
  mailer?: Mailer;
  clock?: () => Date;
}) {
  const notifications = createNotificationsService(db);

  const sendEmail = (
    reminder: Reminder,
    user: { email: string; firstName: string },
    kind: EmailKind,
    idempotencyKey?: string,
  ) =>
    mailer.send({
      to: user.email,
      ...formatReminderEmail({ ...reminder, type: reminder.reminderType }, kind, user.firstName),
      idempotencyKey,
    });

  /** Upcoming visits, bookings and rent dates, read live from the records other features own. Nothing is written. */
  async function schedule(userId: string, now: Date): Promise<ScheduleItem[]> {
    const viewer = (customerId: string) =>
      customerId === userId ? ("customer" as const) : ("host" as const);
    const [visits, bookings, agreements] = await Promise.all([
      db.propertyVisit.findMany({
        where: {
          OR: [{ customerId: userId }, { providerId: userId }],
          scheduledAt: { gte: now },
          status: {
            in: [
              VisitStatus.REQUESTED,
              VisitStatus.APPROVED,
              VisitStatus.RESCHEDULE_REQUESTED,
              VisitStatus.RESCHEDULE_PROPOSED,
            ],
          },
        },
        select: {
          id: true,
          customerId: true,
          scheduledAt: true,
          status: true,
          inquiry: { select: { listing: { select: { title: true } } } },
        },
        orderBy: { scheduledAt: "asc" },
        take: BATCH,
      }),
      db.booking.findMany({
        where: {
          OR: [{ customerId: userId }, { listing: { provider: { userId } } }],
          startAt: { gte: now },
          status: {
            in: [
              BookingStatus.PENDING_PROVIDER,
              BookingStatus.AWAITING_PAYMENT,
              BookingStatus.CONFIRMED,
            ],
          },
        },
        select: {
          id: true,
          customerId: true,
          startAt: true,
          status: true,
          listing: { select: { title: true } },
        },
        orderBy: { startAt: "asc" },
        take: BATCH,
      }),
      db.rentalAgreement.findMany({
        where: { tenantId: userId, status: RentalAgreementStatus.ACTIVE },
        select: {
          id: true,
          startDate: true,
          endDate: true,
          rentDueDay: true,
          monthlyRent: true,
          currency: true,
          listing: { select: { title: true } },
        },
        take: BATCH,
      }),
    ]);
    const items: ScheduleItem[] = [];
    for (const visit of visits)
      items.push({
        id: visit.id,
        type: "VISIT",
        title: visit.inquiry.listing.title,
        at: visit.scheduledAt,
        allDay: false,
        status: visit.status,
        viewer: viewer(visit.customerId),
      });
    for (const booking of bookings)
      items.push({
        id: booking.id,
        type: "BOOKING",
        title: booking.listing.title,
        at: booking.startAt,
        allDay: false,
        status: booking.status,
        viewer: viewer(booking.customerId),
      });
    for (const agreement of agreements) {
      const due = nextRentDue(agreement, now);
      if (due)
        items.push({
          id: agreement.id,
          type: "RENT_DUE",
          title: agreement.listing.title,
          at: instantFor(due),
          allDay: true,
          status: "DUE",
          viewer: "customer",
          amount: agreement.monthlyRent.toString(),
          currency: agreement.currency,
        });
    }
    return items.sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  return {
    listNotifications: (user: Feature4User) => notifications.list(user.id),
    markNotificationRead: (user: Feature4User, id: string) => notifications.markRead(user.id, id),
    markAllNotificationsRead: (user: Feature4User) => notifications.markAllRead(user.id),

    async listReminders(user: Feature4User) {
      const now = clock();
      const [rows, upcoming] = await Promise.all([
        db.reminder.findMany({
          where: { userId: user.id, remindAt: { gte: new Date(now.getTime() - KEEP_PAST_MS) } },
          orderBy: [{ remindAt: "desc" }, { id: "asc" }],
          take: 2 * MAX_ACTIVE_REMINDERS,
        }),
        schedule(user.id, now),
      ]);
      return {
        reminders: rows.reverse().map(serialize),
        upcoming,
        email: { address: user.email, configured: mailer.configured() },
      };
    },

    /** The reminder is saved first, so an email problem never loses it. */
    async createReminder(user: Feature4User, body: unknown) {
      const now = clock();
      const input = parseCreateReminder(body, user.email, now);
      const active = await db.reminder.count({ where: { userId: user.id, remindAt: { gt: now } } });
      if (active >= MAX_ACTIVE_REMINDERS)
        throw new Feature4Error(
          409,
          "REMINDER_LIMIT_REACHED",
          `You can have at most ${MAX_ACTIVE_REMINDERS} upcoming reminders.`,
        );
      const reminder = await db.reminder.create({
        data: {
          userId: user.id,
          reminderType: input.type,
          title: input.title,
          notes: input.notes,
          remindAt: input.remindAt,
          emailEnabled: input.emailEnabled,
        },
      });
      let email: EmailOutcome = { status: "off" };
      if (input.emailEnabled) {
        try {
          await sendEmail(reminder, user, "created", `reminder-created-${reminder.id}`);
          email = { status: "sent" };
        } catch (error) {
          email =
            error instanceof Feature4Error
              ? { status: "failed", code: error.code, message: error.message }
              : {
                  status: "failed",
                  code: "EMAIL_SEND_FAILED",
                  message: "The email could not be sent. Please try again.",
                };
        }
      }
      return { reminder: serialize(reminder), email };
    },

    async deleteReminder(user: Feature4User, rawId: unknown) {
      const id = parseReminderId(rawId);
      const { count } = await db.reminder.deleteMany({ where: { id, userId: user.id } });
      if (!count) throw new Feature4Error(404, "REMINDER_NOT_FOUND", "Reminder not found.");
      return { id, deleted: true };
    },

    async sendTestEmail(user: Feature4User, rawId: unknown) {
      const reminder = await db.reminder.findFirst({
        where: { id: parseReminderId(rawId), userId: user.id },
      });
      if (!reminder) throw new Feature4Error(404, "REMINDER_NOT_FOUND", "Reminder not found.");
      if (!mailer.configured()) throw emailNotConfigured();
      const { id } = await sendEmail(reminder, user, "test");
      return { reminderId: reminder.id, sent: true, emailId: id };
    },

    /**
     * Turns due reminders into in-app alerts and emails. Each step claims its row with a conditional update first,
     * so it is safe when several API servers (for example two teammates) share one database.
     */
    async processDueReminders() {
      const now = clock();
      let notified = 0;
      let emailed = 0;

      const due = await db.reminder.findMany({
        where: { notifiedAt: null, remindAt: { lte: now } },
        orderBy: { remindAt: "asc" },
        take: BATCH,
      });
      for (const reminder of due) {
        notified += await db.$transaction(async (tx) => {
          const { count } = await tx.reminder.updateMany({
            where: { id: reminder.id, notifiedAt: null },
            data: { notifiedAt: now },
          });
          if (count)
            await tx.notification.create({
              data: {
                userId: reminder.userId,
                title: `Reminder: ${reminder.title}`,
                message: reminder.notes ?? "This is the reminder you asked for.",
                notificationType: NotificationType.REMINDER,
                relatedEntityType: "REMINDER",
                relatedEntityId: reminder.id,
              },
            });
          return count;
        });
      }

      // A server without a Resend key leaves the emails for one that has it.
      if (!mailer.configured()) return { notified, emailed };
      const pending = await db.reminder.findMany({
        where: {
          emailEnabled: true,
          emailedAt: null,
          emailAttempts: { lt: MAX_EMAIL_ATTEMPTS },
          remindAt: { lte: now, gte: new Date(now.getTime() - EMAIL_WINDOW_MS) },
        },
        orderBy: { remindAt: "asc" },
        take: BATCH,
      });
      if (!pending.length) return { notified, emailed };
      const users = await db.user.findMany({
        where: { id: { in: pending.map(({ userId }) => userId) } },
        select: { id: true, email: true, firstName: true, isActive: true },
      });
      for (const reminder of pending) {
        const { count } = await db.reminder.updateMany({
          where: { id: reminder.id, emailedAt: null, emailAttempts: reminder.emailAttempts },
          data: { emailedAt: now, emailAttempts: { increment: 1 } },
        });
        const user = users.find(({ id }) => id === reminder.userId);
        if (!count || !user?.isActive) continue;
        try {
          await sendEmail(reminder, user, "due", `reminder-due-${reminder.id}`);
          emailed += 1;
        } catch {
          // The mailer already logged why. Release the claim so the next run can retry, up to the attempt limit.
          await db.reminder.updateMany({ where: { id: reminder.id }, data: { emailedAt: null } });
        }
      }
      return { notified, emailed };
    },
  };
}

export type Feature4Service = ReturnType<typeof createFeature4Service>;

/** Checks for due reminders every minute. It never throws, and stops itself if the reminders table does not exist. */
export function startReminderScheduler(
  service: Pick<Feature4Service, "processDueReminders">,
  intervalMs = 60_000,
) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await service.processDueReminders();
    } catch (error) {
      if (isMissingTable(error)) {
        clearInterval(timer);
        console.warn(
          "[feature4] Reminders are off: apply the Feature 4 database migration, then restart the API.",
        );
      } else {
        console.error(
          "[feature4] Reminder check failed:",
          error instanceof Error ? error.name : "unknown",
        );
      }
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
