import { ListingType, PropertyType, ShortTermCategory } from "@prisma/client";
import type { ChatTurn } from "./chatbot.validation";

/** Reads search filters from plain English or Bangla. Pure (no database access), so every rule is unit-tested. */

export type SearchCriteria = {
  listingType?: ListingType;
  propertyType?: PropertyType;
  category?: ShortTermCategory;
  bedrooms?: number;
  minCapacity?: number;
  minPrice?: number;
  maxPrice?: number;
};
export type KnownLocation = { city: string; area: string | null };
export type LocationMatch = { cities: string[]; areas: string[] };

const MAX_PRICE = 9_999_999_999; // Decimal(12,2)
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const CATEGORY_WORDS: ReadonlyArray<readonly [RegExp, ShortTermCategory]> = [
  [/\b(turf|futsal|football|cricket)\b|টার্ফ/, ShortTermCategory.SPORTS_TURF],
  [/\bresorts?\b|রিসোর্ট/, ShortTermCategory.RESORT],
  [/\b(movie|cinema|theat(er|re))\b/, ShortTermCategory.MOVIE_THEATER],
  [/\bgam(e|ing) ?zones?\b|\bgaming\b/, ShortTermCategory.GAMING_ZONE],
  [/\b(private|candle ?light) dining\b/, ShortTermCategory.PRIVATE_DINING],
  [
    /\b(part(y|ies)|halls?|wedding|birthday|banquet)\b|পার্টি|কমিউনিটি সেন্টার/,
    ShortTermCategory.PARTY_HALL,
  ],
  [
    /\bshort[- ]?(stay|term) (flat|apartment)s?\b|\bshort[- ]?stays?\b|\b(per|a) night\b|\bnightly\b/,
    ShortTermCategory.SHORT_STAY_FLAT,
  ],
];
const PROPERTY_WORDS: ReadonlyArray<readonly [RegExp, PropertyType]> = [
  [/\b(flat|apartment)s?\b|ফ্ল্যাট|অ্যাপার্টমেন্ট/, PropertyType.APARTMENT],
  [/\bhouses?\b/, PropertyType.HOUSE],
  [/\boffices?\b|অফিস/, PropertyType.OFFICE],
  [/\b(rooms?|sublets?|seats?)\b|সাবলেট/, PropertyType.ROOM],
];
const SHORT_TERM_WORDS = /\b(venues?|event spaces?|short[- ]?term|hourly|per hour)\b|ভেন্যু/;
const LONG_TERM_WORDS =
  /\b(bachelors?|famil(y|ies)|long[- ]?term|monthly|per month|to-?let|rentals?)\b|ব্যাচেলর|বাসা/;
const FIND_WORDS =
  /\b(find|show|search|looking for|recommend|suggest|listings?|places? to (stay|live|rent)|cheap(er|est)?)\b|খুঁজ|দেখাও|দেখান/;

/** Lower-cases, and turns Bangla digits into 0-9 so one set of patterns covers both languages. */
function normalise(text: string) {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
}

const UNITS: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  hajar: 1e3,
  hazar: 1e3,
  হাজার: 1e3,
  lakh: 1e5,
  lac: 1e5,
  লাখ: 1e5,
};
const AMOUNT = String.raw`(?:bdt|tk\.?|taka|৳)?\s*(\d[\d,]*(?:\.\d+)?)(?:\s*(k|thousand|hajar|hazar|হাজার|lakh|lac|লাখ)(?![a-z]))?`;
const MAX_BEFORE = new RegExp(
  String.raw`(?:under|below|less than|max(?:imum)?(?: of)?|up ?to|within|at most|no more than|budget(?: is| of|:)?|<=?)\s*${AMOUNT}`,
  "g",
);
const MIN_BEFORE = new RegExp(
  String.raw`(?:over|above|(?<!no )more than|at least|min(?:imum)?(?: of)?|starting (?:from|at)|>=?)\s*${AMOUNT}`,
  "g",
);
const MAX_AFTER = new RegExp(
  String.raw`${AMOUNT}(?:ের|র)?\s*(?:টাকা)?(?:র)?\s*(?:নিচে|মধ্যে|কম)`,
  "g",
);
const RANGE = new RegExp(String.raw`${AMOUNT}\s*(?:-|–|to|and|থেকে)\s*${AMOUNT}`, "g");
/** A number counting something else ("at least 2 bedrooms", "over 500 guests", "within 3 months") is not a price. */
const NOT_MONEY =
  /^[\s-]*(bed|bath|bhk|br\b|room|guest|people|person|pax|month|week|day|hour|night|year|km|min|sq|%|জন|বেড|মাস)/;

function toAmount(digits: string, unit: string | undefined): number | undefined {
  const value = Number(digits.replaceAll(",", "")) * (unit ? UNITS[unit] : 1);
  // Bare small numbers ("under 20") are too ambiguous to filter on.
  return Number.isFinite(value) && value >= 100 && value <= MAX_PRICE ? value : undefined;
}

/** Matches that are followed by a counted thing are skipped. */
function moneyMatches(text: string, pattern: RegExp) {
  return [...text.matchAll(pattern)].filter(
    (match) => !NOT_MONEY.test(text.slice(match.index + match[0].length)),
  );
}

function firstAmount(text: string, pattern: RegExp): number | undefined {
  for (const match of moneyMatches(text, pattern)) {
    const amount = toAmount(match[1], match[2]);
    if (amount !== undefined) return amount;
  }
  return undefined;
}

function readPrice(text: string): Pick<SearchCriteria, "minPrice" | "maxPrice"> {
  for (const match of moneyMatches(text, RANGE)) {
    // "10-20k" means 10k to 20k.
    const low = toAmount(match[1], match[2] ?? match[4]);
    const high = toAmount(match[3], match[4]);
    if (low !== undefined && high !== undefined && low < high)
      return { minPrice: low, maxPrice: high };
  }
  const maxPrice = firstAmount(text, MAX_BEFORE) ?? firstAmount(text, MAX_AFTER);
  const minPrice = firstAmount(text, MIN_BEFORE);
  return {
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    ...(minPrice !== undefined && (maxPrice === undefined || minPrice <= maxPrice)
      ? { minPrice }
      : {}),
  };
}

function readBedrooms(text: string) {
  const match =
    /(?<![\d.])(\d{1,2}|one|two|three|four|five|six)[\s-]*(?:bed(?:room)?s?\b|bhk\b|br\b|বেড)/.exec(
      text,
    );
  return match ? (NUMBER_WORDS[match[1]] ?? Number(match[1])) : undefined;
}

function readGuests(text: string) {
  const match = /(?<![\d.,])(\d{1,5})\s*\+?\s*(?:guests?\b|people\b|persons?\b|pax\b|জন)/.exec(
    text,
  );
  return match ? Number(match[1]) : undefined;
}

/** Decides long-term or short-term from the kind of place named, or else from what was asked about it. */
function applyListingType(criteria: SearchCriteria, text: string) {
  const category = CATEGORY_WORDS.find(([pattern]) => pattern.test(text))?.[1];
  let propertyType = PROPERTY_WORDS.find(([pattern]) => pattern.test(text))?.[1];
  // "2 bed room flat" describes bedrooms, not a single-room rental.
  if (criteria.bedrooms !== undefined && propertyType === PropertyType.ROOM)
    propertyType = undefined;

  const onlyGuests =
    criteria.minCapacity !== undefined && criteria.bedrooms === undefined && !propertyType;
  if (category) {
    criteria.listingType = ListingType.SHORT_TERM;
    criteria.category = category;
  } else if (SHORT_TERM_WORDS.test(text) || onlyGuests) {
    criteria.listingType = ListingType.SHORT_TERM;
  } else if (propertyType || criteria.bedrooms !== undefined || LONG_TERM_WORDS.test(text)) {
    criteria.listingType = ListingType.LONG_TERM;
    if (propertyType) criteria.propertyType = propertyType;
  }
}

/** Turns "Find a 2-bedroom flat under 20k BDT" into filters. Only what the text states is set. */
export function extractCriteria(message: string): SearchCriteria {
  const text = normalise(message);
  const criteria: SearchCriteria = readPrice(text);
  const bedrooms = readBedrooms(text);
  if (bedrooms !== undefined) criteria.bedrooms = bedrooms;
  const guests = readGuests(text);
  if (guests !== undefined) criteria.minCapacity = guests;

  applyListingType(criteria, text);
  // Bedrooms exist only on long-term listings and capacity only on short-term ones.
  if (criteria.listingType === ListingType.LONG_TERM) delete criteria.minCapacity;
  if (criteria.listingType === ListingType.SHORT_TERM) delete criteria.bedrooms;
  return criteria;
}

/** A listing lookup is cheap and harmless, so anything that could be about finding a place counts. */
export function looksLikeSearch(message: string) {
  return Object.keys(extractCriteria(message)).length > 0 || FIND_WORDS.test(normalise(message));
}

/** "Bashundhara R/A" -> "bashundhara", "Uttara Sector 7" -> "uttara": people rarely type the full area name. */
function areaBase(area: string) {
  return normalise(area)
    .split(/\s+(?=\d|sector\b|block\b|road\b|r\/a\b|section\b)/)[0]
    .trim();
}

function mentions(text: string, name: string) {
  if (name.length < 3) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{M}\\d])${escaped}(?![\\p{L}\\p{M}\\d])`, "u").test(text);
}

/** Matches only places that exist in our listings; an area is more specific than its city, so it wins. */
export function matchLocations(message: string, known: readonly KnownLocation[]): LocationMatch {
  const text = normalise(message);
  const areas = new Set<string>();
  const cities = new Set<string>();
  for (const { city, area } of known) {
    if (area && mentions(text, areaBase(area))) areas.add(area);
    if (mentions(text, normalise(city).trim())) cities.add(city);
  }
  return { areas: [...areas], cities: areas.size ? [] : [...cities] };
}

/**
 * Combines the new message with the latest earlier search, so "what about in Mirpur?" keeps the old budget.
 * Naming a different kind of place ("a party hall instead") starts over.
 */
export function resolveSearch(
  message: string,
  history: readonly ChatTurn[],
  known: readonly KnownLocation[],
): { criteria: SearchCriteria; location: LocationMatch } {
  const current = extractCriteria(message);
  const location = matchLocations(message, known);
  const previous = history
    .filter((turn) => turn.role === "user" && looksLikeSearch(turn.content))
    .at(-1)?.content;
  if (previous === undefined) return { criteria: current, location };

  const earlier = extractCriteria(previous);
  const differs = (["listingType", "propertyType", "category"] as const).some(
    (key) =>
      current[key] !== undefined && earlier[key] !== undefined && current[key] !== earlier[key],
  );
  if (differs) return { criteria: current, location };
  // A new price replaces the whole old range, so the two can never contradict each other.
  if (current.minPrice !== undefined || current.maxPrice !== undefined) {
    delete earlier.minPrice;
    delete earlier.maxPrice;
  }
  const hasLocation = location.areas.length > 0 || location.cities.length > 0;
  return {
    criteria: { ...earlier, ...current },
    location: hasLocation ? location : matchLocations(previous, known),
  };
}
