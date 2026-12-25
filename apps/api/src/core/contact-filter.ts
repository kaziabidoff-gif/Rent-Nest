import { REPEAT_WORDS, TEEN_WORDS, TENS_WORDS, UNIT_WORDS } from "./number-words";

/**
 * Hides contact details in text that people write to each other. It runs on the server before
 * anything is saved, so the detail itself is never stored. No filter catches everything.
 */
export const HIDDEN = "[hidden]";

export type HiddenKind = "PHONE" | "EMAIL" | "LINK" | "APP" | "CODE";
export type FilterResult = { text: string; hidden: HiddenKind[] };
type FilterOptions = {
  /** The same sender's recent messages, oldest first, to catch a number sent in pieces. */
  earlier?: readonly string[];
  /** Both people may now see each other's details, but one-time codes stay hidden. */
  contactsOpen?: boolean;
};

type Span = { start: number; end: number; kind: HiddenKind };
type DigitToken = { start: number; end: number; digits: string };

/** Zero-width joiners stay: Bangla spelling needs them. */
const UNWANTED =
  /[\u0000-\u0008\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

export function cleanText(text: string): string {
  return text
    .replace(UNWANTED, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Same length as the input, so positions found here are positions in the original. */
const asciiDigits = (text: string) =>
  text.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - "০".charCodeAt(0)));

function matches(text: string, pattern: RegExp, kind: HiddenKind, group = 0): Span[] {
  return Array.from(text.matchAll(pattern), (match) => {
    const [start, end] = match.indices![group]!;
    return { start, end, kind };
  });
}

// ---- One-time codes ----

const CODE_WORD = String.raw`(?<!(?:ticket|post|postal|area|zip)\s)(?:\b(?:otp|pin|code|password|passcode)\b|কোড|ওটিপি|পিন)`;
const CODE_DIGITS = String.raw`(?<![\w])(\d{4,8})(?![\w])`;
const CODE_AFTER_WORD = new RegExp(`${CODE_WORD}[^\\d]{0,20}?${CODE_DIGITS}`, "dgi");
const CODE_BEFORE_WORD = new RegExp(`${CODE_DIGITS}[^\\d\\n]{0,12}?${CODE_WORD}`, "dgi");

// ---- Emails and links ----

const DOT = String.raw`(?:\.|\s*\(dot\)\s*|\s*\[dot\]\s*|\s+dot\s+|\s*ডট\s*)`;
const AT = String.raw`(?:\s*@\s*|\s*\(at\)\s*|\s*\[at\]\s*)`;
const MAIL_HOSTS = "gmail|yahoo|hotmail|outlook|icloud|proton|protonmail";
const EMAIL = new RegExp(String.raw`[\w.+-]+${AT}[\w-]+(?:${DOT}[a-z]{2,})+`, "dgi");
const EMAIL_SPELLED = new RegExp(
  String.raw`[\w.+-]+\s+at\s+(?:(?:${MAIL_HOSTS})(?:${DOT}[a-z]{2,})*|[\w-]+${DOT}(?:com|net|org)\b)`,
  "dgi",
);

const TOP_LEVEL = "com|net|org|io|me|bd|co|xyz|info|app|link|ly|gg|shop|site|online|biz";
const LINK = new RegExp(
  String.raw`(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:${TOP_LEVEL})\b(?:\/\S*)?`,
  "dgi",
);

// ---- App names with a username or number ----

const APP = String.raw`(?:\bwhats\s?app\b|\bimo\b|\btelegram\b|\bmessenger\b|\bviber\b|\bfacebook\b|\bfb\b|\binstagram\b|\binsta\b|হোয়াটস\u200d?(?:অ্যা|এ)প|ইমো|টেলিগ্রাম|মেসেঞ্জার)`;
const LABEL = String.raw`(?:\s*\b(?:id|number|no\.?|num|username|user name|handle|name)\b|\s*(?:নাম্বার|নম্বর))`;
const JOINER = String.raw`(?:\s+(?:is|as)\b|\s*[:=\-])`;
const APP_HANDLE = new RegExp(
  [
    // "imo: rahim_khan", "whatsapp number is 1712345678"
    String.raw`${APP}(?:${LABEL}(?:${JOINER})?|${JOINER})\s*@?[\w.]{3,}`,
    // "whatsapp rahim99": no label, so the word has to look like a username
    String.raw`${APP}\s+@?(?=[\w.]*[\d_])[\w.]{3,}`,
  ].join("|"),
  "dgi",
);
const AT_HANDLE = /(?<![\w.])@[a-z0-9_.]{3,}/dgi;

// ---- Phone numbers ----

const WORD = /\d+|[a-z]+|[\u0980-\u09ff\u200c\u200d]+/gi;

/** Reads "twenty one", "double three" and "সাত" as the digits they stand for. */
function digitTokens(text: string): DigitToken[] {
  const words = Array.from(text.matchAll(WORD), (match) => ({
    value: match[0].toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
  const tokens: DigitToken[] = [];
  for (let index = 0; index < words.length; index++) {
    const { value, start, end } = words[index]!;
    const next = words[index + 1];
    const nextUnit = next ? UNIT_WORDS[next.value] : undefined;
    if (/^\d+$/.test(value)) tokens.push({ start, end, digits: value });
    else if (REPEAT_WORDS[value] && nextUnit) {
      tokens.push({ start, end: next!.end, digits: nextUnit.repeat(REPEAT_WORDS[value]) });
      index++;
    } else if (TENS_WORDS[value]) {
      const unit = nextUnit && nextUnit !== "0" ? nextUnit : null;
      tokens.push({
        start,
        end: unit ? next!.end : end,
        digits: TENS_WORDS[value] + (unit ?? "0"),
      });
      if (unit) index++;
    } else {
      const digits = UNIT_WORDS[value] ?? TEEN_WORDS[value];
      if (digits) tokens.push({ start, end, digits });
    }
  }
  return tokens;
}

/** Characters people put between the parts of one number. */
const SEPARATORS = /^[\s.\-()+,_*·–—|\u200c\u200d]{0,4}$/;

function clusters(text: string): DigitToken[][] {
  const groups: DigitToken[][] = [];
  for (const token of digitTokens(text)) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    if (previous && SEPARATORS.test(text.slice(previous.end, token.start))) group!.push(token);
    else groups.push([token]);
  }
  return groups;
}

/** A Bangladeshi mobile number with or without +88, or any number written with +880. */
const PHONE = /^(?:(?:880|0|8801?0?)1[3-9]\d{8}|880\d{7,11})$/;

/** A number starts and ends on a whole token, so part of a long price is never taken for one. */
function phoneSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (const group of clusters(text)) {
    for (let first = 0; first < group.length; first++) {
      let digits = "";
      let last = -1;
      for (let index = first; index < group.length; index++) {
        digits += group[index]!.digits;
        if (PHONE.test(digits)) last = index;
      }
      if (last < 0) continue;
      const opening = text.slice(0, group[first]!.start).match(/[+(]+$/)?.[0].length ?? 0;
      spans.push({ start: group[first]!.start - opening, end: group[last]!.end, kind: "PHONE" });
      first = last;
    }
  }
  return spans;
}

const FRAGMENT_MAX_LENGTH = 40;
const FRAGMENT_MAX_GAP = 1;

/** The digit groups that recent short messages ended with, oldest first. */
function earlierFragments(earlier: readonly string[]): string[] {
  const fragments: string[] = [];
  let gap = 0;
  for (const message of [...earlier].reverse()) {
    const text = asciiDigits(message);
    const group = text.length <= FRAGMENT_MAX_LENGTH ? clusters(text).at(-1) : undefined;
    if (group) {
      fragments.unshift(group.map((token) => token.digits).join(""));
      gap = 0;
    } else if (++gap > FRAGMENT_MAX_GAP) break;
  }
  return fragments;
}

/** Hides the part of this message that completes a number begun in earlier ones. */
function splitPhoneSpans(text: string, earlier: readonly string[]): Span[] {
  const fragments = earlierFragments(earlier);
  const beginnings = fragments.map((_, index) => fragments.slice(index).join(""));
  return clusters(text).flatMap((group): Span[] => {
    let digits = "";
    for (const token of group) {
      digits += token.digits;
      if (beginnings.some((beginning) => PHONE.test(beginning + digits)))
        return [{ start: group[0]!.start, end: token.end, kind: "PHONE" }];
    }
    return [];
  });
}

/** True when the message spells out a phone number instead of typing it. */
export function writesPhoneInWords(input: string) {
  const text = asciiDigits(cleanText(input));
  return phoneSpans(text).some((span) =>
    /[a-z\u0980-\u09ff]{2}/i.test(text.slice(span.start, span.end)),
  );
}

const STARTED_NUMBER = /^(?:01[3-9]|8801)\d{4,}$/;

/** Pieces that already read like the start of a mobile number, before it is long enough to hide. */
export function splitNumberStarted(input: string, earlier: readonly string[]) {
  const fragments = earlierFragments(earlier);
  const group = clusters(asciiDigits(cleanText(input))).at(-1);
  if (!group || !fragments.length) return false;
  const current = group.map((token) => token.digits).join("");
  return fragments.some((_, index) => {
    const joined = fragments.slice(index).join("") + current;
    return STARTED_NUMBER.test(joined) && !STARTED_NUMBER.test(fragments.slice(index).join(""));
  });
}

// ---- Putting it together ----

function findSpans(text: string, options: FilterOptions): Span[] {
  const shadow = asciiDigits(text);
  const codes = [
    ...matches(shadow, CODE_AFTER_WORD, "CODE", 1),
    ...matches(shadow, CODE_BEFORE_WORD, "CODE", 1),
  ];
  if (options.contactsOpen) return codes;
  return [
    ...codes,
    ...matches(shadow, EMAIL, "EMAIL"),
    ...matches(shadow, EMAIL_SPELLED, "EMAIL"),
    ...matches(shadow, APP_HANDLE, "APP"),
    ...matches(shadow, AT_HANDLE, "APP"),
    ...matches(shadow, LINK, "LINK"),
    ...phoneSpans(shadow),
    ...splitPhoneSpans(shadow, options.earlier ?? []),
  ];
}

/** Overlapping finds become one, so a message never reads "[hidden][hidden]". */
function merge(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const previous = merged.at(-1);
    if (previous && span.start <= previous.end) previous.end = Math.max(previous.end, span.end);
    else merged.push({ ...span });
  }
  return merged;
}

export function hideContacts(input: string, options: FilterOptions = {}): FilterResult {
  const text = cleanText(input);
  const spans = merge(findSpans(text, options));
  let result = "";
  let copied = 0;
  for (const span of spans) {
    result += text.slice(copied, span.start) + HIDDEN;
    copied = span.end;
  }
  return {
    text: result + text.slice(copied),
    hidden: [...new Set(spans.map((span) => span.kind))],
  };
}
