import { cleanText, hideContacts, splitNumberStarted, writesPhoneInWords } from "./contact-filter";

/**
 * Notices, with plain rules, attempts to get around the app. Nothing is blocked here: a repeat
 * sender is listed for an admin, who sees only the kind and the count, never the message.
 */
export type MisconductKind = "SPLIT_NUMBER" | "SPELLED_NUMBER" | "PAY_OUTSIDE" | "TALK_OUTSIDE";

const RECENT_MESSAGES = 3;

const MONEY = String.raw`(?:money|advance|deposit|rent|payment|taka|tk|bkash|bikash|nagad|rocket)`;
const PAY_OUTSIDE = [
  // "send the advance to my bKash", "pay the deposit on nagad"
  String.raw`\b(?:send|pay|transfer|give)\b[^.?!]{0,40}\b(?:to|on|in|through|via)\s+(?:my\s+)?(?:bkash|bikash|nagad|rocket|bank)\b`,
  String.raw`\b(?:bkash|bikash|nagad|rocket)\s+(?:me|it to me)\b`,
  String.raw`\b(?:send|transfer)\s+(?:me\s+)?(?:the\s+)?${MONEY}\b[^.?!]{0,30}\b(?:bkash|bikash|nagad|rocket|bank)\b`,
  String.raw`\bpay\s+(?:me\s+)?(?:directly|in cash|by cash|by hand)\b`,
  String.raw`\b${MONEY}\b[^.?!]{0,30}\boutside\s+(?:the\s+)?(?:app|website|site|platform)\b`,
  String.raw`(?:বিকাশ|নগদ|রকেট)(?:ে)?[^।?!]{0,20}(?:করুন|করেন|করো|দিন|দেন|পাঠান|পাঠাও)`,
].map((pattern) => new RegExp(pattern, "i"));

const CHAT_APP = String.raw`(?:whats\s?app|imo|telegram|messenger|viber|facebook|fb|instagram)`;
const TALK_OUTSIDE = [
  String.raw`\b(?:call|phone|ring)\s+(?:me|my\s+(?:number|phone))\b`,
  String.raw`\bgive me a (?:call|ring)\b`,
  String.raw`\b(?:text|message|msg|inbox|add|contact|find)\s+me\s+(?:on|at|in)\s+${CHAT_APP}\b`,
  String.raw`\b(?:talk|chat|continue|come|move|speak)\b[^.?!]{0,20}\b(?:on|to)\s+${CHAT_APP}\b`,
  String.raw`\b(?:talk|chat|continue|deal|speak|contact)\b[^.?!]{0,30}\boutside\s+(?:the\s+|this\s+)?(?:app|website|site|platform)\b`,
  String.raw`(?:ফোন|কল)\s*(?:দিন|দেন|করুন|করেন|দিও|করো)`,
  String.raw`(?:হোয়াটস\u200d?(?:অ্যা|এ)পে?|ইমোতে|টেলিগ্রামে|মেসেঞ্জারে)\s*(?:আসুন|আসেন|আসো|কথা|মেসেজ|নক)`,
].map((pattern) => new RegExp(pattern, "i"));

/** "don't call me" and "never send money" are warnings, not requests. */
const REFUSAL = /\b(?:don'?t|do not|never|no need to|cannot|can'?t|please not)\b[^.?!]{0,15}$/i;

function asks(text: string, patterns: RegExp[]) {
  return patterns.some((pattern) => {
    const match = pattern.exec(text);
    return match !== null && !REFUSAL.test(text.slice(0, match.index));
  });
}

type Options = {
  /** The same sender's recent messages in this conversation, oldest first. */
  earlier?: readonly string[];
  contactsOpen?: boolean;
};

export function findMisconduct(input: string, options: Options = {}): MisconductKind[] {
  if (options.contactsOpen) return [];
  const text = cleanText(input);
  const earlier = (options.earlier ?? []).slice(-RECENT_MESSAGES).map(cleanText);
  const before = earlier.join(" ");
  const together = `${before} ${text}`;
  // Only what this message adds counts, so one request is not flagged again and again.
  const added = (patterns: RegExp[]) => asks(together, patterns) && !asks(before, patterns);

  const found: MisconductKind[] = [];
  const completesNumber =
    hideContacts(text, { earlier }).hidden.includes("PHONE") &&
    !hideContacts(text).hidden.includes("PHONE");
  if (completesNumber || splitNumberStarted(text, earlier)) found.push("SPLIT_NUMBER");
  if (writesPhoneInWords(text)) found.push("SPELLED_NUMBER");
  if (added(PAY_OUTSIDE)) found.push("PAY_OUTSIDE");
  if (added(TALK_OUTSIDE)) found.push("TALK_OUTSIDE");
  return found;
}
