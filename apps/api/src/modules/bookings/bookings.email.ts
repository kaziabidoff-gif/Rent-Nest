import {
  createResendMailer,
  formatReminderTime,
  type Mailer,
} from "../notifications/reminders.email";

export type BookingEmailEvent =
  "requested" | "approved" | "paid" | "rejected" | "cancelled" | "hostCancelled";
export type BookingEmailInfo = {
  id: string;
  reference: string;
  listingTitle: string;
  startAt: Date;
  endAt: Date;
  totalPrice: string;
  currency: string;
  customerId: string;
  providerUserId: string;
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const mailer: Mailer = createResendMailer();

type Copy = { subject: string; intro: string };
const CUSTOMER_COPY: Record<BookingEmailEvent, Copy> = {
  requested: {
    subject: "Booking request sent",
    intro: "Your request was sent to the host. They have 24 hours to approve it.",
  },
  approved: {
    subject: "Pay to confirm your booking",
    intro:
      "The host approved your request. Open your bookings page and pay within 24 hours, or before it starts, to confirm it. Test payment. No real money moves.",
  },
  paid: {
    subject: "Booking confirmed",
    intro: "Your test payment arrived and your booking is confirmed. No real money moved.",
  },
  hostCancelled: {
    subject: "The host cancelled your booking",
    intro: "The host cancelled your booking. Anything you paid is marked for a full refund.",
  },
  rejected: {
    subject: "Booking declined",
    intro: "The host declined your request. You have not been charged.",
  },
  cancelled: { subject: "Booking cancelled", intro: "Your booking was cancelled." },
};
const HOST_COPY: Partial<Record<BookingEmailEvent, Copy>> = {
  approved: {
    subject: "You accepted a booking request",
    intro: "The guest has been asked to pay. We will email you when the payment arrives.",
  },
  paid: { subject: "Booking paid", intro: "A customer paid for their booking of your listing." },
  requested: {
    subject: "New booking request",
    intro:
      "A customer wants to book your listing. Open your bookings page to approve or decline within 24 hours.",
  },
  cancelled: {
    subject: "Booking cancelled",
    intro: "A customer cancelled their booking for your listing.",
  },
};

/** Inline styles with the brand colours, because email clients ignore stylesheets. All dynamic text is escaped. */
export function formatBookingEmail(copy: Copy, info: BookingEmailInfo, firstName: string) {
  const hello = firstName ? `Hello ${firstName},` : "Hello,";
  const rows = [
    ["Listing", info.listingTitle],
    ["From", formatReminderTime(info.startAt)],
    ["To", formatReminderTime(info.endAt)],
    ["Total", `${info.currency} ${info.totalPrice}`],
    ["Reference", info.reference],
  ];
  return {
    subject: `${copy.subject}: ${info.listingTitle}`,
    text: [
      hello,
      "",
      copy.intro,
      "",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      "",
      "Manage your bookings in your Rent & Nest dashboard.",
    ].join("\n"),
    html: `<div style="background:#F6F4ED;padding:24px;font-family:Arial,sans-serif;color:#252A27">
<div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E9E0;border-radius:16px;overflow:hidden">
<div style="background:#234B40;color:#FFFFFF;padding:18px 24px;font-size:18px;font-weight:bold">Rent &amp; Nest</div>
<div style="padding:24px;line-height:1.5"><p style="margin:0 0 12px">${escapeHtml(hello)}</p><p style="margin:0 0 18px">${escapeHtml(copy.intro)}</p>
<div style="background:#E5E9E0;border-radius:12px;padding:16px">${rows.map(([label, value]) => `<p style="margin:4px 0"><span style="color:#68736B">${label}:</span> <strong>${escapeHtml(value)}</strong></p>`).join("")}</div>
<p style="margin:18px 0 0;color:#68736B;font-size:13px">Manage your bookings in your Rent &amp; Nest dashboard.</p></div></div></div>`,
  };
}

/** Best effort: the booking is already saved, so a missing key or refused address is logged and never thrown. */
export async function sendBookingEmails(
  event: BookingEmailEvent,
  info: BookingEmailInfo,
  send: Mailer = mailer,
  loadUsers = async (ids: string[]) =>
    (await import("../../core/db")).prisma.user.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true, email: true, firstName: true },
    }),
) {
  if (!send.configured()) return;
  try {
    const users = await loadUsers([info.customerId, info.providerUserId]);
    const targets = [
      {
        user: users.find((u) => u.id === info.customerId),
        copy: CUSTOMER_COPY[event],
        who: "customer",
      },
      {
        user: users.find((u) => u.id === info.providerUserId),
        copy: HOST_COPY[event],
        who: "host",
      },
    ];
    await Promise.allSettled(
      targets.map(async ({ user, copy, who }) => {
        if (!user || !copy) return;
        try {
          await send.send({
            to: user.email,
            ...formatBookingEmail(copy, info, user.firstName),
            idempotencyKey: `booking-${info.id}-${event}-${who}`,
          });
        } catch (error) {
          console.error(
            `[bookings] ${who} email not sent for ${event}:`,
            error instanceof Error ? error.message : "unknown error",
          );
        }
      }),
    );
  } catch (error) {
    console.error(
      "[bookings] email step failed:",
      error instanceof Error ? error.message : "unknown error",
    );
  }
}
