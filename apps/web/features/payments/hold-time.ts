import { localeFor, type Lang } from "@/shared/i18n";

const HOUR_MS = 3_600_000;
/** A short hold counts down by the second; a long one says when it ends, in Bangladesh time. */
export const countsDown = (msLeft: number) => msLeft <= HOUR_MS;

export const clock = (ms: number) =>
  `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export const payBy = (lang: Lang, value: string) =>
  new Date(value).toLocaleString(localeFor(lang), {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });
