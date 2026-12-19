// Feature 4: Notifications, Calendar & Reminders (Maisha)
import type { Lang } from "../../../shared/i18n";
import { ApiError } from "../../../shared/api/client";
import type { ReminderType } from "./feature4-notifications-types";

const en = {
  loading: "Loading…", retry: "Try again", close: "Close",
  bellTitle: "Notifications", bellEmpty: "You have no notifications yet.", markRead: "Mark as read", markAll: "Mark all as read",
  seeAll: "See all", reminders: "Reminders", unread: "Unread",
  title: "Reminders & schedule", intro: "Visits, bookings and rent dates in one place. All times are Bangladesh time.",
  emailOff: "Email alerts are not set up on this server yet. Your reminders will still appear in the app.",
  calendar: "Calendar", prevMonth: "Previous month", nextMonth: "Next month", today: "today", itemCount: "{n} scheduled",
  calendarHelp: "Choose a day to see only that day.", showAll: "Show all days", showing: "Showing {date}",
  newReminder: "New reminder", type: "Type", what: "What should we remind you about?", whatHint: "For example: pay December rent",
  date: "Date", time: "Time", notes: "Notes (optional)", emailAlert: "Email alert", emailAlertHint: "Sends a confirmation now and a reminder to {email} when it is due.",
  save: "Save reminder", saving: "Saving…",
  upcoming: "From your account", upcomingEmpty: "No upcoming visits, bookings or rent dates.", remindMe: "Remind me", remindMeAbout: "Remind me about {title}", view: "View details",
  mine: "Your reminders", mineEmpty: "No reminders yet. Create one with the form.", past: "Past 30 days", dayEmpty: "Nothing on this day.",
  inApp: "In-app alert", withEmail: "In-app and email alert", due: "Done",
  testEmail: "Send test email", sending: "Sending…", remove: "Delete", removeConfirm: "Delete this reminder?", removeYes: "Yes, delete", removeNo: "Keep it",
  created: "Reminder saved.", createdEmailed: "Reminder saved. A confirmation email is on its way.", createdEmailFailed: "Reminder saved, but the email was not sent.",
  deleted: "Reminder deleted.", testSent: "Test email sent. Check your inbox and spam folder.", filled: "Details added to the form. Check the time, then save.",
  needTitle: "Enter what to remind you about.", needFuture: "Choose a date and time in the future.",
  rentDueOn: "Rent due", allDay: "All day",
  types: { VISIT: "Property visit", BOOKING: "Booking", RENT_DUE: "Rent due", CUSTOM: "Other" } as Record<ReminderType, string>,
  statuses: {
    REQUESTED: "Waiting for approval", APPROVED: "Confirmed", RESCHEDULE_REQUESTED: "Reschedule requested", RESCHEDULE_PROPOSED: "New time proposed",
    PENDING_PROVIDER: "Waiting for approval", AWAITING_PAYMENT: "Awaiting payment", CONFIRMED: "Confirmed", DUE: "Due",
  } as Record<string, string>,
  errors: {
    NETWORK_ERROR: "Could not reach Rent & Nest. Check your connection and try again.",
    RATE_LIMITED: "Too many requests. Wait a minute and try again.",
    REMINDERS_NOT_READY: "Reminders are not available yet. The database update for this feature has not been applied.",
    REMINDER_NOT_FOUND: "This reminder no longer exists.",
    REMINDER_LIMIT_REACHED: "You have reached the limit of 100 upcoming reminders. Delete some first.",
    EMAIL_NOT_CONFIGURED: "Email alerts are not set up on this server.",
    EMAIL_KEY_INVALID: "The email service rejected this server's key.",
    EMAIL_LIMIT_REACHED: "The email limit was reached. Try again later.",
    EMAIL_RECIPIENT_NOT_ALLOWED: "The email service refused this address. In test mode, it only delivers to the address of the Resend account owner.",
    EMAIL_SEND_FAILED: "The email could not be sent. Try again.",
  } as Record<string, string>,
  errorGeneric: "Something went wrong. Please try again.",
  sessionExpired: "Your session has expired. Sign in again.",
};

export type Feature4Strings = typeof en;

const bn: Feature4Strings = {
  loading: "লোড হচ্ছে…", retry: "আবার চেষ্টা করুন", close: "বন্ধ করুন",
  bellTitle: "নোটিফিকেশন", bellEmpty: "এখনো কোনো নোটিফিকেশন নেই।", markRead: "পঠিত হিসেবে চিহ্নিত করুন", markAll: "সব পঠিত করুন",
  seeAll: "সব দেখুন", reminders: "রিমাইন্ডার", unread: "অপঠিত",
  title: "রিমাইন্ডার ও সময়সূচি", intro: "পরিদর্শন, বুকিং ও ভাড়ার তারিখ এক জায়গায়। সব সময় বাংলাদেশ সময় অনুযায়ী।",
  emailOff: "এই সার্ভারে এখনো ইমেইল অ্যালার্ট চালু করা হয়নি। আপনার রিমাইন্ডার অ্যাপে দেখা যাবে।",
  calendar: "ক্যালেন্ডার", prevMonth: "আগের মাস", nextMonth: "পরের মাস", today: "আজ", itemCount: "{n}টি নির্ধারিত",
  calendarHelp: "শুধু একটি দিনের তথ্য দেখতে দিনটি বেছে নিন।", showAll: "সব দিন দেখুন", showing: "দেখানো হচ্ছে: {date}",
  newReminder: "নতুন রিমাইন্ডার", type: "ধরন", what: "কী বিষয়ে মনে করিয়ে দেব?", whatHint: "যেমন: ডিসেম্বরের ভাড়া দেওয়া",
  date: "তারিখ", time: "সময়", notes: "নোট (ঐচ্ছিক)", emailAlert: "ইমেইল অ্যালার্ট", emailAlertHint: "এখন একটি নিশ্চিতকরণ এবং সময় হলে একটি রিমাইন্ডার {email} ঠিকানায় পাঠানো হবে।",
  save: "রিমাইন্ডার সেভ করুন", saving: "সেভ হচ্ছে…",
  upcoming: "আপনার অ্যাকাউন্ট থেকে", upcomingEmpty: "সামনে কোনো পরিদর্শন, বুকিং বা ভাড়ার তারিখ নেই।", remindMe: "মনে করিয়ে দিন", remindMeAbout: "{title} সম্পর্কে মনে করিয়ে দিন", view: "বিস্তারিত দেখুন",
  mine: "আপনার রিমাইন্ডার", mineEmpty: "এখনো কোনো রিমাইন্ডার নেই। ফর্ম থেকে একটি তৈরি করুন।", past: "গত ৩০ দিন", dayEmpty: "এই দিনে কিছু নেই।",
  inApp: "অ্যাপে অ্যালার্ট", withEmail: "অ্যাপ ও ইমেইলে অ্যালার্ট", due: "সম্পন্ন",
  testEmail: "পরীক্ষামূলক ইমেইল পাঠান", sending: "পাঠানো হচ্ছে…", remove: "মুছুন", removeConfirm: "এই রিমাইন্ডার মুছবেন?", removeYes: "হ্যাঁ, মুছুন", removeNo: "রেখে দিন",
  created: "রিমাইন্ডার সেভ হয়েছে।", createdEmailed: "রিমাইন্ডার সেভ হয়েছে। নিশ্চিতকরণ ইমেইল পাঠানো হয়েছে।", createdEmailFailed: "রিমাইন্ডার সেভ হয়েছে, তবে ইমেইল পাঠানো যায়নি।",
  deleted: "রিমাইন্ডার মুছে ফেলা হয়েছে।", testSent: "পরীক্ষামূলক ইমেইল পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।", filled: "ফর্মে তথ্য যোগ হয়েছে। সময় দেখে সেভ করুন।",
  needTitle: "কী বিষয়ে মনে করিয়ে দেব তা লিখুন।", needFuture: "ভবিষ্যতের একটি তারিখ ও সময় বেছে নিন।",
  rentDueOn: "ভাড়া দেওয়ার দিন", allDay: "সারা দিন",
  types: { VISIT: "বাসা পরিদর্শন", BOOKING: "বুকিং", RENT_DUE: "ভাড়া দেওয়ার তারিখ", CUSTOM: "অন্যান্য" },
  statuses: {
    REQUESTED: "অনুমোদনের অপেক্ষায়", APPROVED: "নিশ্চিত", RESCHEDULE_REQUESTED: "সময় বদলের অনুরোধ", RESCHEDULE_PROPOSED: "নতুন সময়ের প্রস্তাব",
    PENDING_PROVIDER: "অনুমোদনের অপেক্ষায়", AWAITING_PAYMENT: "পেমেন্টের অপেক্ষায়", CONFIRMED: "নিশ্চিত", DUE: "বাকি",
  },
  errors: {
    NETWORK_ERROR: "Rent & Nest-এ সংযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
    RATE_LIMITED: "অনেক বেশি অনুরোধ হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।",
    REMINDERS_NOT_READY: "রিমাইন্ডার এখনো চালু হয়নি। এই ফিচারের ডাটাবেস আপডেট এখনো প্রয়োগ করা হয়নি।",
    REMINDER_NOT_FOUND: "এই রিমাইন্ডার আর নেই।",
    REMINDER_LIMIT_REACHED: "সর্বোচ্চ ১০০টি আসন্ন রিমাইন্ডার রাখা যায়। আগে কয়েকটি মুছুন।",
    EMAIL_NOT_CONFIGURED: "এই সার্ভারে ইমেইল অ্যালার্ট চালু করা হয়নি।",
    EMAIL_KEY_INVALID: "ইমেইল সেবা এই সার্ভারের কী গ্রহণ করেনি।",
    EMAIL_LIMIT_REACHED: "ইমেইলের সীমা শেষ হয়েছে। পরে আবার চেষ্টা করুন।",
    EMAIL_RECIPIENT_NOT_ALLOWED: "ইমেইল সেবা এই ঠিকানা গ্রহণ করেনি। পরীক্ষামূলক মোডে শুধু Resend অ্যাকাউন্টের মালিকের ঠিকানায় ইমেইল যায়।",
    EMAIL_SEND_FAILED: "ইমেইল পাঠানো যায়নি। আবার চেষ্টা করুন।",
  },
  errorGeneric: "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।",
  sessionExpired: "আপনার সেশনের মেয়াদ শেষ। আবার সাইন ইন করুন।",
};

/** Kept with the feature, so the shared dictionaries only need the one sidebar label. */
export const FEATURE4_STRINGS: Record<Lang, Feature4Strings> = { en, bn };

export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));

/** Localised text for a known error code; otherwise the API's own message. */
export function feature4ErrorText(s: Feature4Strings, error: unknown): string {
  if (!(error instanceof ApiError)) return s.errorGeneric;
  const details = error.details.map(({ message }) => message).join(" ");
  return s.errors[error.code] ?? (details || error.message || s.errorGeneric);
}
