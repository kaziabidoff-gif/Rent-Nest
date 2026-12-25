/** The words on Explore's cards and pins, in the reader's language. */
import { formatNumber, localeFor, type DictKey, type Lang } from "@/shared/i18n";
import { type Listing, type ShortTermDetails } from "../listings/listings.types";
import { kindOf, metersFrom, type Kind, type Point } from "./explore-items";

export type Translate = (key: DictKey, values?: Record<string, string | number>) => string;

export const KIND_NAMES: Record<Kind, DictKey> = {
  experience: "explore.experience",
  stay: "explore.stay",
  rent: "explore.rent",
};

type Unit = "person" | "night" | "hour" | "session" | "month" | "day";

function unitOf(listing: Pick<Listing, "listingType" | "shortTermDetails">): Unit {
  if (listing.listingType === "EXPERIENCE") return "person";
  const details = listing.shortTermDetails;
  if (!details) return "month";
  if (details.durationUnit === "NIGHT") return "night";
  if (details.pricingUnit === "HOUR") return "hour";
  return details.pricingUnit === "SESSION" ? "session" : "day";
}

export function money(amount: number, lang: Lang): string {
  return `৳${formatNumber(lang, amount)}`;
}

/** "৳1.2k" on a map pin. */
export function pinPrice(amount: number, lang: Lang): string {
  if (amount < 1000) return money(Math.round(amount), lang);
  const thousands = formatNumber(lang, Number((amount / 1000).toFixed(1)));
  return lang === "bn" ? `৳${thousands} হা.` : `৳${thousands}k`;
}

/** The amount with its short suffix ("/night") or its long one ("per night"). */
export function priceLabel(listing: Listing, t: Translate, lang: Lang) {
  const unit = unitOf(listing);
  return {
    amount: money(listing.price, lang),
    suffix: t(`explore.${unit}`),
    per: t(`explore.per.${unit}`),
  };
}

/** "Experience · 3 hours", "Stay · Nightly", "Venue · Hourly", "Per session", "Rent · Monthly". */
export function chipLabel(listing: Listing, t: Translate, lang: Lang): string {
  if (listing.experienceDetails) {
    const length = lengthLabel(listing.experienceDetails.durationMinutes, t, lang);
    return `${t("explore.experience")} · ${length}`;
  }
  const unit = unitOf(listing);
  if (unit === "month") return `${t("explore.rent")} · ${t("explore.monthly")}`;
  if (unit === "session") return t("explore.perSession");
  if (unit === "night") return `${t("explore.stay")} · ${t("explore.nightly")}`;
  return `${t("explore.venue")} · ${t(unit === "hour" ? "explore.hourly" : "explore.daily")}`;
}

/** Under an hour in minutes, under a day in hours to the nearest half, otherwise in days. */
function lengthLabel(minutes: number, t: Translate, lang: Lang): string {
  if (minutes < 60) return t("explore.minutes", { n: formatNumber(lang, minutes) });
  if (minutes >= 1440) {
    return t("explore.days", { n: formatNumber(lang, Math.round(minutes / 1440)) });
  }
  const hours = Math.round(minutes / 30) / 2;
  return hours === 1 ? t("explore.oneHour") : t("explore.hours", { n: formatNumber(lang, hours) });
}

export function distanceLabel(
  listing: Listing,
  origin: Point | null,
  t: Translate,
  lang: Lang,
): string | null {
  const meters = metersFrom(listing, origin);
  if (meters === null) return null;
  const kilometres = new Intl.NumberFormat(localeFor(lang), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(meters / 1000);
  return t("explore.km", { n: kilometres });
}

/** The area, with how far it is once we know where the person is. */
export function placeLine(
  listing: Listing,
  origin: Point | null,
  t: Translate,
  lang: Lang,
): string {
  const parts = [listing.area ?? listing.city, distanceLabel(listing, origin, t, lang)];
  return parts.filter(Boolean).join(" · ");
}

/** "Sat, 7:30 AM" in Dhaka time, for the next open time of an experience. */
export function whenLine(listing: Listing, lang: Lang): string | null {
  if (!listing.nextSessionAt) return null;
  const start = new Date(listing.nextSessionAt);
  const zone = { timeZone: "Asia/Dhaka" };
  const locale = lang === "bn" ? localeFor(lang) : "en-US";
  const day = new Intl.DateTimeFormat(locale, { ...zone, weekday: "short" }).format(start);
  const time = new Intl.DateTimeFormat(locale, {
    ...zone,
    hour: "numeric",
    minute: "2-digit",
  }).format(start);
  return `${day}, ${time}`;
}

const CAPACITY_WORDS: Partial<Record<ShortTermDetails["category"], DictKey>> = {
  SPORTS_TURF: "explore.players",
  SHORT_STAY_FLAT: "explore.sleeps",
  PARTY_HALL: "explore.holds",
};

/** One short fact about the space itself. */
export function factLine(listing: Listing, t: Translate, lang: Lang): string | null {
  const space = listing.shortTermDetails;
  if (space) {
    const key = CAPACITY_WORDS[space.category] ?? "explore.guests";
    return t(key, { n: formatNumber(lang, space.capacity) });
  }
  const home = listing.longTermDetails;
  if (!home) return null;
  const facts = [
    home.bedrooms === null ? null : t("explore.beds", { n: formatNumber(lang, home.bedrooms) }),
    home.bathrooms === null ? null : t("explore.baths", { n: formatNumber(lang, home.bathrooms) }),
    home.floorAreaSqft === null
      ? null
      : t("explore.sqft", { n: formatNumber(lang, home.floorAreaSqft) }),
  ];
  return facts.filter(Boolean).join(", ") || null;
}
