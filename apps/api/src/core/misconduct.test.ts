import assert from "node:assert/strict";
import test from "node:test";
import { findMisconduct } from "./misconduct";

const kinds = (text: string, earlier: string[] = []) => findMisconduct(text, { earlier });

test("a number split over several messages is noticed", () => {
  assert.deepEqual(kinds("345678", ["017", "12"]), ["SPLIT_NUMBER"]);
  assert.deepEqual(kinds("two three four", ["zero one seven", "one two"]), ["SPLIT_NUMBER"]);
  assert.deepEqual(kinds("৩৪৫৬", ["০১৭", "১২"]), ["SPLIT_NUMBER"]);
});

test("a number written in words is noticed", () => {
  assert.deepEqual(kinds("zero one seven one two three four five six seven eight"), [
    "SPELLED_NUMBER",
  ]);
  assert.deepEqual(kinds("শূন্য এক সাত এক দুই তিন চার পাঁচ ছয় সাত আট"), ["SPELLED_NUMBER"]);
});

test("asking to pay outside the app is noticed", () => {
  for (const text of [
    "Send the advance to my bKash today",
    "bkash me 5000 and I will keep it for you",
    "You can pay me directly in cash, it is cheaper",
    "Let's do the payment outside the app",
    "অ্যাডভান্স বিকাশ করুন",
    "নগদে টাকা পাঠান",
  ])
    assert.deepEqual(kinds(text), ["PAY_OUTSIDE"], text);
  assert.deepEqual(kinds("on my bkash please", ["send the advance"]), ["PAY_OUTSIDE"]);
});

test("asking to talk outside the app is noticed", () => {
  for (const text of [
    "Call me tonight",
    "Text me on WhatsApp",
    "Let's talk on imo",
    "Can we continue this outside the app?",
    "আমাকে ফোন দিন",
    "হোয়াটসঅ্যাপে আসুন",
  ])
    assert.deepEqual(kinds(text), ["TALK_OUTSIDE"], text);
});

test("ordinary questions are not flagged", () => {
  for (const text of [
    "What is the advance?",
    "Is the advance two months of rent?",
    "Do you accept bKash?",
    "Never send money before a visit",
    "Please don't call me, I am at work",
    "The rent is 18000 taka and the advance is 36000",
    "Do you use WhatsApp?",
    "We can call it done",
    "অ্যাডভান্স কত?",
  ])
    assert.deepEqual(kinds(text), [], text);
});

test("an old request is not counted again on the next message", () => {
  assert.deepEqual(kinds("See you on Friday", ["Call me tonight"]), []);
});

test("nothing is flagged once contacts are open", () => {
  assert.deepEqual(findMisconduct("Call me on 01712345678", { contactsOpen: true }), []);
});
