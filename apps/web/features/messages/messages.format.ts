import { localeFor, type Lang } from "@/shared/i18n";

const format = (lang: Lang, value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(localeFor(lang), { ...options, timeZone: "Asia/Dhaka" }).format(
    new Date(value),
  );

export const clockTime = (lang: Lang, value: string) =>
  format(lang, value, { hour: "numeric", minute: "2-digit" });

export const dayAndTime = (lang: Lang, value: string) =>
  format(lang, value, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const longDate = (lang: Lang, value: string) =>
  format(lang, value, { day: "numeric", month: "long" });

/** The time for today's messages, the date for older ones. */
export function listTime(lang: Lang, value: string) {
  const today = new Date().toDateString() === new Date(value).toDateString();
  return today ? clockTime(lang, value) : format(lang, value, { day: "numeric", month: "short" });
}
