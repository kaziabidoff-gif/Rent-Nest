// Feature 4: Notifications, Calendar & Reminders (Maisha)

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  notificationType: string;
  isRead: boolean;
  createdAt: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  /** The page this is about, or null when there is none. */
  path: string | null;
};
export type NotificationsResponse = { notifications: AppNotification[]; unread: number };

export const REMINDER_TYPES = ["VISIT", "BOOKING", "RENT_DUE", "CUSTOM"] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];

/** A reminder the user created. */
export type Reminder = {
  id: string;
  type: ReminderType;
  title: string;
  notes: string | null;
  remindAt: string;
  emailEnabled: boolean;
  notifiedAt: string | null;
  emailedAt: string | null;
  createdAt: string;
};

/** An upcoming visit, booking or rent date read from the user's account. `viewer` is their side of it. */
export type ScheduleItem = {
  id: string;
  type: Exclude<ReminderType, "CUSTOM">;
  title: string;
  at: string;
  allDay: boolean;
  status: string;
  viewer: "customer" | "host";
  amount?: string;
  currency?: string;
};

export type RemindersResponse = {
  reminders: Reminder[];
  upcoming: ScheduleItem[];
  email: { address: string; configured: boolean };
};
export type CreateReminderInput = {
  type: ReminderType;
  title: string;
  notes?: string;
  remindAt: string;
  emailEnabled: boolean;
};
export type CreateReminderResponse = {
  reminder: Reminder;
  email: { status: "off" | "sent" | "failed"; code?: string; message?: string };
};
