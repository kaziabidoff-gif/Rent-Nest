// Feature 4: Notifications, Calendar & Reminders (Maisha)
import { Resend } from "resend";
import { emailNotConfigured, Feature4Error } from "./feature4-notifications.errors";
import { isEmail, type ReminderTypeName } from "./feature4-notifications.validation";

const DEFAULT_FROM = "onboarding@resend.dev";
const TIMEOUT_MS = 10_000;

export type EmailKind = "created" | "due" | "test";
export type EmailReminder = {
  title: string;
  notes: string | null;
  remindAt: Date;
  type: ReminderTypeName;
};
export type EmailContent = { subject: string; html: string; text: string };
export type OutgoingEmail = EmailContent & { to: string; idempotencyKey?: string };
export type Mailer = { configured(): boolean; send(email: OutgoingEmail): Promise<{ id: string }> };

const TYPE_LABEL: Record<ReminderTypeName, string> = {
  VISIT: "Property visit",
  BOOKING: "Booking",
  RENT_DUE: "Rent due",
  CUSTOM: "Reminder",
};
const COPY: Record<EmailKind, { subject: string; intro: string }> = {
  created: {
    subject: "Reminder set",
    intro: "Your reminder is saved. We will email you again when it is due.",
  },
  due: { subject: "Reminder", intro: "This is the reminder you asked for." },
  test: { subject: "Test reminder", intro: "This is a test of your reminder email." },
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function formatReminderTime(date: Date) {
  return `${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(date)} (Bangladesh time)`;
}

/** Inline styles with the brand colours, because email clients ignore stylesheets. User text is always escaped. */
export function formatReminderEmail(
  reminder: EmailReminder,
  kind: EmailKind,
  firstName = "",
): EmailContent {
  const { subject, intro } = COPY[kind];
  const hello = firstName ? `Hello ${firstName},` : "Hello,";
  const when = formatReminderTime(reminder.remindAt);
  const label = TYPE_LABEL[reminder.type];
  const footer = "You can manage your reminders in your Rent & Nest dashboard.";
  return {
    subject: `${subject}: ${reminder.title}`,
    text: [
      hello,
      "",
      intro,
      "",
      `${label}: ${reminder.title}`,
      `When: ${when}`,
      ...(reminder.notes ? [`Notes: ${reminder.notes}`] : []),
      "",
      footer,
    ].join("\n"),
    html: `<div style="background:#F6F4ED;padding:24px;font-family:Arial,sans-serif;color:#252A27">
<div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E9E0;border-radius:16px;overflow:hidden">
<div style="background:#234B40;color:#FFFFFF;padding:18px 24px;font-size:18px;font-weight:bold">Rent &amp; Nest</div>
<div style="padding:24px;line-height:1.5">
<p style="margin:0 0 12px">${escapeHtml(hello)}</p>
<p style="margin:0 0 18px">${intro}</p>
<div style="background:#E5E9E0;border-radius:12px;padding:16px">
<p style="margin:0;color:#68736B;font-size:13px">${label}</p>
<p style="margin:4px 0;font-size:18px;font-weight:bold">${escapeHtml(reminder.title)}</p>
<p style="margin:0">${when}</p>
${reminder.notes ? `<p style="margin:10px 0 0">${escapeHtml(reminder.notes).replace(/\r?\n/g, "<br>")}</p>` : ""}
</div>
<p style="margin:18px 0 0;color:#68736B;font-size:13px">${escapeHtml(footer)}</p>
</div></div></div>`,
  };
}

/** Accepts `name@domain` or `Name <name@domain>`. Returns null when the configured sender is unusable. */
export function readSender(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM;
  if (isEmail(raw)) return `Rent & Nest <${raw}>`;
  const address = /^[^<>\r\n]+<([^<>]+)>$/.exec(raw)?.[1];
  return isEmail(address) ? raw : null;
}

type ResendFailure = { name?: string; statusCode?: number | null };

/** Resend's own message can name the account owner's address, so it is never passed on. */
export function toEmailError({ name = "", statusCode }: ResendFailure): Feature4Error {
  if (statusCode === 401 || /api_key$/.test(name))
    return new Feature4Error(
      503,
      "EMAIL_KEY_INVALID",
      "The email service rejected the server's API key.",
    );
  if (statusCode === 429 || /quota_exceeded$|^rate_limit/.test(name))
    return new Feature4Error(
      503,
      "EMAIL_LIMIT_REACHED",
      "The email limit was reached. Please try again later.",
    );
  if (statusCode === 403)
    return new Feature4Error(
      502,
      "EMAIL_RECIPIENT_NOT_ALLOWED",
      "The email service refused this sender or address. With the onboarding@resend.dev test sender, emails only reach the Resend account owner's own address.",
    );
  return new Feature4Error(
    502,
    "EMAIL_SEND_FAILED",
    "The email could not be sent. Please try again.",
  );
}

/** The key is read on every call and only here, so the API starts and runs without one. */
export function createResendMailer(env: NodeJS.ProcessEnv = process.env): Mailer {
  const settings = () => {
    const key = env.RESEND_API_KEY?.trim();
    const from = readSender(env);
    return key && from ? { key, from } : null;
  };
  return {
    configured: () => settings() !== null,
    async send({ to, subject, html, text, idempotencyKey }) {
      const config = settings();
      if (!config) throw emailNotConfigured();
      let timer: NodeJS.Timeout | undefined;
      try {
        const timeout = new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
        });
        const request = new Resend(config.key).emails.send(
          { from: config.from, to, subject, html, text },
          idempotencyKey ? { idempotencyKey } : undefined,
        );
        const { data, error } = await Promise.race([request, timeout]);
        if (error) {
          console.error("[feature4] Resend refused an email:", error.name, error.statusCode);
          throw toEmailError(error);
        }
        return { id: data.id };
      } catch (error) {
        throw error instanceof Feature4Error ? error : toEmailError({});
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
