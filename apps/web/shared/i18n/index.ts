import { bn } from "./bn";
import { en, type DictKey, type Dictionary } from "./en";

export type Lang = "en" | "bn";
export type { DictKey, Dictionary };
export const LANG_COOKIE = "rn_lang";
export const DEFAULT_LANG: Lang = "en";

export function parseLang(value: string | undefined | null): Lang {
  return value === "bn" ? "bn" : DEFAULT_LANG;
}

export function getDictionary(lang: Lang): Dictionary {
  return lang === "bn" ? bn : en;
}

/** Look up a key and fill `{placeholders}`. Works on server and client. */
export function translate(
  dict: Dictionary,
  key: DictKey,
  values?: Record<string, string | number>,
): string {
  const text = dict[key];
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** Locale for Intl formatting. Prices keep the "৳" sign wherever they are formatted. */
export function localeFor(lang: Lang): string {
  return lang === "bn" ? "bn-BD" : "en-BD";
}

export function formatNumber(lang: Lang, value: number): string {
  return new Intl.NumberFormat(localeFor(lang)).format(value);
}

export function formatDate(lang: Lang, value: string | number | Date): string {
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: "medium" }).format(new Date(value));
}
