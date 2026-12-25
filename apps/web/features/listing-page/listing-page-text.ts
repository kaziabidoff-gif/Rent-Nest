import { formatNumber, localeFor, type Lang } from "@/shared/i18n";
import type { Listing, LongTermDetails, ShortTermDetails } from "../listings/listings.types";

type Translate = (key: never, values?: Record<string, string | number>) => string;

export type HeadlineFact = {
  icon: "clock" | "group" | "language" | "bed" | "bath" | "area";
  text: string;
};

export function money(amount: number, lang: Lang): string {
  return `৳${formatNumber(lang, amount)}`;
}

/** What the price buys: a person, a month, an hour, a session or a day. */
export function priceUnit(listing: Listing, t: Translate): string {
  if (listing.listingType === "EXPERIENCE") return t("page.perPerson" as never);
  if (listing.listingType === "LONG_TERM") return t("page.perMonth" as never);
  const unit = listing.shortTermDetails?.pricingUnit;
  if (listing.shortTermDetails?.durationUnit === "NIGHT") return t("page.perNight" as never);
  if (unit === "HOUR") return t("page.perHour" as never);
  return t((unit === "SESSION" ? "page.perSession" : "page.perDay") as never);
}

export function lengthText(minutes: number, t: Translate, lang: Lang): string {
  if (minutes % 60 !== 0) return t("page.minutes" as never, { n: formatNumber(lang, minutes) });
  const hours = minutes / 60;
  const key = hours === 1 ? "page.hour" : "page.hours";
  return t(key as never, { n: formatNumber(lang, hours) });
}

function stayLength(details: ShortTermDetails, t: Translate, lang: Lang): string | null {
  if (details.pricingUnit === "SESSION" && details.sessionDurationMinutes)
    return lengthText(details.sessionDurationMinutes, t, lang);
  if (!details.minimumDuration) return null;
  const keys = { HOUR: "page.hour", DAY: "page.dayUnit", NIGHT: "page.nightUnit" } as const;
  const length = t(keys[details.durationUnit] as never, {
    n: formatNumber(lang, details.minimumDuration),
  });
  return t("page.atLeast" as never, { length });
}

function languageName(name: string, lang: Lang): string {
  if (lang !== "bn") return name;
  return { Bangla: "বাংলা", English: "ইংরেজি" }[name] ?? name;
}

function homeFacts(details: LongTermDetails, t: Translate, lang: Lang): HeadlineFact[] {
  const { bedrooms, bathrooms, floorAreaSqft } = details;
  const facts: HeadlineFact[] = [];
  const add = (icon: HeadlineFact["icon"], key: string, value: number) =>
    facts.push({ icon, text: t(key as never, { n: formatNumber(lang, value) }) });
  if (bedrooms !== null) add("bed", bedrooms === 1 ? "page.bed" : "page.beds", bedrooms);
  if (bathrooms !== null) add("bath", bathrooms === 1 ? "page.bath" : "page.baths", bathrooms);
  if (floorAreaSqft !== null) add("area", "page.sqft", floorAreaSqft);
  return facts;
}

/** The short facts under the title. Anything the host left blank is left out. */
export function headlineFacts(listing: Listing, t: Translate, lang: Lang): HeadlineFact[] {
  const experience = listing.experienceDetails;
  if (experience) {
    const languages = experience.languages.map((name) => languageName(name, lang)).join(", ");
    return [
      { icon: "clock", text: lengthText(experience.durationMinutes, t, lang) },
      {
        icon: "group",
        text: t("page.upTo" as never, { n: formatNumber(lang, experience.maxGuests) }),
      },
      ...(languages ? [{ icon: "language" as const, text: languages }] : []),
    ];
  }
  const stay = listing.shortTermDetails;
  if (stay) {
    const length = stayLength(stay, t, lang);
    const times = [
      stay.checkInTime && t("page.checkIn" as never, { time: stay.checkInTime }),
      stay.checkOutTime && t("page.checkOut" as never, { time: stay.checkOutTime }),
    ].filter(Boolean);
    return [
      ...(length ? [{ icon: "clock" as const, text: length }] : []),
      { icon: "group", text: t("page.upTo" as never, { n: formatNumber(lang, stay.capacity) }) },
      ...(times.length ? [{ icon: "clock" as const, text: times.join(", ") }] : []),
    ];
  }
  return listing.longTermDetails ? homeFacts(listing.longTermDetails, t, lang) : [];
}

export type HomeRow = { label: string; value: string };

/** "4th" in English; Bangla shows the number. */
function floorName(floor: number, lang: Lang): string {
  if (lang !== "en") return formatNumber(lang, floor);
  const teen = floor % 100 >= 11 && floor % 100 <= 13;
  const suffix = teen ? "th" : (["th", "st", "nd", "rd"][floor % 10] ?? "th");
  return `${floor}${suffix}`;
}

/** The "free from, floor, minimum stay, furniture" grid of a home. */
export function homeRows(
  details: LongTermDetails,
  t: Translate,
  lang: Lang,
  now = new Date(),
): HomeRow[] {
  const { availableFrom, floorNumber, minimumLeaseMonths, furnished } = details;
  const rows: HomeRow[] = [];
  const add = (label: string, value: string) => rows.push({ label: t(label as never), value });
  if (availableFrom) {
    const date = new Date(availableFrom);
    const day = new Intl.DateTimeFormat(lang === "bn" ? localeFor(lang) : "en-GB", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
    add("page.freeFrom", date <= now ? t("page.now" as never) : day.format(date));
  }
  if (floorNumber !== null) {
    const floor = floorNumber === 0 ? t("page.ground" as never) : floorName(floorNumber, lang);
    add("page.floor", floor);
  }
  if (minimumLeaseMonths !== null) {
    const key = minimumLeaseMonths === 1 ? "page.month" : "page.months";
    add("page.minStay", t(key as never, { n: formatNumber(lang, minimumLeaseMonths) }));
  }
  if (furnished !== null)
    add("page.furniture", t((furnished ? "page.furnished" : "page.unfurnished") as never));
  return rows;
}

/** Says how many months of rent the advance is, only when it is a whole number of them. */
export function advanceNote(advance: number, rent: number, t: Translate, lang: Lang): string {
  const months = rent > 0 ? advance / rent : 0;
  if (months === 1) return t("page.advanceMonth" as never);
  if (months === 2) return t("page.advanceTwo" as never);
  if (Number.isInteger(months) && months > 1)
    return t("page.advanceMonths" as never, { n: formatNumber(lang, months) });
  return t("page.advanceNote" as never);
}
