import assert from "node:assert/strict";
import test from "node:test";
import { HIDDEN, cleanText, hideContacts } from "./contact-filter";

/** Each of these must lose the contact detail. The second value is what must not survive. */
const HIDE: Array<[string, string]> = [
  ["Call me on 01712345678", "01712345678"],
  ["My number is +880 1712-345678 ok", "345678"],
  ["+8801912345678", "1912345678"],
  ["880 1812 345678", "345678"],
  ["017 1234 5678", "5678"],
  ["017.1234.5678", "5678"],
  ["0 1 7 1 2 3 4 5 6 7 8", "5 6 7 8"],
  ["(017) 123-45678", "45678"],
  ["০১৭১২৩৪৫৬৭৮ এ ফোন দিন", "৩৪৫৬৭৮"],
  ["+৮৮০ ১৭১২ ৩৪৫৬৭৮", "৩৪৫৬৭৮"],
  ["zero one seven one two three four five six seven eight", "seven eight"],
  ["oh one seven one two, three four five, six seven eight", "six seven"],
  ["zero one seven twelve thirty four fifty six seventy eight", "seventy eight"],
  ["zero one seven double one two two three three four four", "four four"],
  ["শূন্য এক সাত এক দুই তিন চার পাঁচ ছয় সাত আট", "সাত আট"],
  ["01712 three four five 678", "678"],
  ["rahim.k@gmail.com", "rahim"],
  ["mail: RAHIM_99@yahoo.co.uk", "yahoo"],
  ["rahim at gmail dot com", "gmail"],
  ["rahim (at) gmail (dot) com", "rahim"],
  ["rahim [at] outlook [dot] com", "outlook"],
  ["rahim at gmail", "gmail"],
  ["rahim@gmail dot com", "rahim"],
  ["see https://example.com/room?id=2", "example.com"],
  ["go to www.myflat.net now", "myflat"],
  ["myflat.com.bd has photos", "myflat"],
  ["wa.me/8801712345678", "wa.me"],
  ["whatsapp id: rahim99", "rahim99"],
  ["my WhatsApp number is 1712345678", "1712345678"],
  ["imo: rahim_khan", "rahim_khan"],
  ["telegram @rahimk", "rahimk"],
  ["Messenger username rahim.k", "rahim.k"],
  ["find me on facebook as rahim.khan", "rahim.khan"],
  ["add @rahim_k on insta", "rahim_k"],
  ["হোয়াটসঅ্যাপ: rahim99", "rahim99"],
  ["your OTP is 482913", "482913"],
  ["4821 is the code", "4821"],
  ["pin: ১২৩৪৫৬", "১২৩৪৫৬"],
  ["017\u200b1234\u200b5678", "5678"],
];

/** Ordinary messages about renting. Nothing in them may change. */
const KEEP = [
  "The rent is 18,000 per month",
  "৳18000 advance and 36000 deposit",
  "Price 2500000 taka",
  "১৮,০০০ টাকা ভাড়া",
  "Free from 1 January 2027",
  "Can we come on 12/01/2027 at 5:00 PM?",
  "Visit 2026-12-28, between 10:30 and 11:45",
  "01-12-2026 to 05-01-2027",
  "House 27, Road 8/A, Dhanmondi",
  "Flat B-4, house no. 112, road 13, block C",
  "It is 1250 sq ft with 3 bedrooms and 2 bathrooms",
  "Floor 7 of 9. Lift and 2 parking spaces",
  "Ticket code RN4K7Q2M",
  "My booking reference is BK-20261225-AB12CD",
  "One or two people? We are three, seven with guests",
  "Do you use WhatsApp?",
  "I have no telegram account",
  "imo the second room is better",
  "The code of conduct is on page 2",
  "Meet at Gate 2. Please be on time.",
  "Look at the dot on the map",
  "Electricity was 1,850 last month and gas 1080",
  "We paid 120000 in 2025",
  "Room size 12x14 feet",
  "Call it a day at 6 pm",
];

test("contact details are replaced with [hidden]", () => {
  for (const [message, secret] of HIDE) {
    const result = hideContacts(message);
    assert.ok(result.text.includes(HIDDEN), `not hidden: ${message} -> ${result.text}`);
    assert.ok(!result.text.includes(secret), `leaked: ${message} -> ${result.text}`);
    assert.ok(result.hidden.length > 0, message);
  }
});

test("prices, dates, times, addresses, sizes and ticket codes are left alone", () => {
  for (const message of KEEP) {
    assert.deepEqual(hideContacts(message), { text: message, hidden: [] }, message);
  }
});

test("the words around a hidden detail stay", () => {
  assert.equal(
    hideContacts("We work near Farmgate. My number is 01712345678, call after 6.").text,
    `We work near Farmgate. My number is ${HIDDEN}, call after 6.`,
  );
});

test("a number split over several messages is caught at the part that completes it", () => {
  assert.equal(hideContacts("345678", { earlier: ["017", "12"] }).text, HIDDEN);
  assert.equal(hideContacts("2345678", { earlier: ["0171", "ok then"] }).text, HIDDEN);
  assert.equal(
    hideContacts("five six seven eight", { earlier: ["zero one seven", "one two three four"] })
      .text,
    HIDDEN,
  );
});

test("unrelated numbers in earlier messages do not hide later ones", () => {
  for (const [message, earlier] of [
    ["18000 taka", ["Is it floor 3?"]],
    ["5678", ["The house number is 12"]],
    ["25000", ["Rent for the flat on road 017 is higher than the other one we saw"]],
  ] as Array<[string, string[]]>) {
    assert.deepEqual(hideContacts(message, { earlier }), { text: message, hidden: [] }, message);
  }
});

test("once contacts are open only one-time codes stay hidden", () => {
  assert.equal(hideContacts("01712345678", { contactsOpen: true }).text, "01712345678");
  assert.equal(
    hideContacts("the OTP is 4821", { contactsOpen: true }).text,
    `the OTP is ${HIDDEN}`,
  );
});

test("text is cleaned of invisible and control characters", () => {
  assert.equal(cleanText("  hi\u200b\u202e there\u0000\n\n\n\nbye  "), "hi there\n\nbye");
});
