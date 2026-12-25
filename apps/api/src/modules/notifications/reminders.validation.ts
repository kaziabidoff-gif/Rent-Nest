// Feature 4: Notifications, Calendar & Reminders (Maisha)
import { isUuid } from "../../core/uuid";
import { isDateKey } from "../availability/availability.dhaka-time";
import { Feature4Error, type FieldIssue } from "./reminders.errors";

export const REMINDER_TYPES = ["VISIT", "BOOKING", "RENT_DUE", "CUSTOM"] as const;
export type ReminderTypeName = (typeof REMINDER_TYPES)[number];

export const MAX_TITLE = 120;
export const MAX_NOTES = 500;
const MAX_AHEAD_MS = 366 * 86_400_000;
// A time zone is required, so "9 am" can never be read differently on the server.
const ISO_INSTANT =
  /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/;
const EMAIL = /^[^\s@<>"',;:]+@[^\s@<>"',;:.]+(?:\.[^\s@<>"',;:.]+)+$/;

export type ReminderInput = {
  type: ReminderTypeName;
  title: string;
  notes: string | null;
  remindAt: Date;
  emailEnabled: boolean;
};

export function isEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 320 && EMAIL.test(value);
}

export function parseInstant(value: unknown): Date | null {
  const match = typeof value === "string" ? ISO_INSTANT.exec(value) : null;
  return match && isDateKey(match[1]) ? new Date(value as string) : null;
}

/**
 * `email` is optional and may only repeat the account's own address. Emails always go to the signed-in user,
 * so the API cannot be used to send mail to strangers.
 */
export function parseCreateReminder(
  body: unknown,
  accountEmail: string,
  now = new Date(),
): ReminderInput {
  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  const issues: FieldIssue[] = [];
  const issue = (field: string, message: string) => {
    issues.push({ field, message });
  };

  const type = input.type ?? "CUSTOM";
  if (!REMINDER_TYPES.includes(type as ReminderTypeName))
    issue("type", `Type must be one of ${REMINDER_TYPES.join(", ")}.`);

  // One line only: the title becomes an email subject.
  const title =
    typeof input.title === "string" ? input.title.replace(/[\s\p{Cc}]+/gu, " ").trim() : "";
  if (!title || title.length > MAX_TITLE)
    issue("title", `Title must be 1 to ${MAX_TITLE} characters.`);

  let notes: string | null = null;
  if (input.notes !== undefined && input.notes !== null) {
    if (
      typeof input.notes !== "string" ||
      input.notes.trim().length > MAX_NOTES ||
      input.notes.includes("\0")
    )
      issue("notes", `Notes must be at most ${MAX_NOTES} characters.`);
    else notes = input.notes.trim() || null;
  }

  const remindAt = parseInstant(input.remindAt);
  if (!remindAt) issue("remindAt", "Choose a valid date and time (ISO 8601 with a time zone).");
  else if (remindAt <= now) issue("remindAt", "The reminder must be in the future.");
  else if (remindAt.getTime() - now.getTime() > MAX_AHEAD_MS)
    issue("remindAt", "The reminder must be within one year.");

  if (input.emailEnabled !== undefined && typeof input.emailEnabled !== "boolean")
    issue("emailEnabled", "The email alert must be on or off.");

  if (input.email !== undefined) {
    if (!isEmail(input.email)) issue("email", "Enter a valid email address.");
    else if (input.email.toLowerCase() !== accountEmail.toLowerCase())
      issue("email", "Reminder emails can only go to your own account email.");
  }

  if (issues.length || !remindAt)
    throw new Feature4Error(400, "VALIDATION_ERROR", "The request contains invalid data.", issues);
  return {
    type: type as ReminderTypeName,
    title,
    notes,
    remindAt,
    emailEnabled: input.emailEnabled === true,
  };
}

/** A malformed ID can never exist, so it answers exactly like a missing reminder. */
export function parseReminderId(value: unknown): string {
  if (!isUuid(value)) throw new Feature4Error(404, "REMINDER_NOT_FOUND", "Reminder not found.");
  return value;
}
