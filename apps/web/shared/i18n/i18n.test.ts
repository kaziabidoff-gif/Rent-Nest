import test from "node:test";
import assert from "node:assert/strict";
import { bn } from "./bn";
import { en } from "./en";
import { translate } from "./index";

test("English and Bangla have exactly the same keys", () => {
  assert.deepEqual(Object.keys(bn).sort(), Object.keys(en).sort());
});

test("the submitted message is exact in both languages", () => {
  assert.equal(en["apply.submitted"], "The All Mighty Admin will see your wishes soon!");
  assert.equal(bn["apply.submitted"], "The All Mighty Admin will see your wishes soon!");
});

test("placeholders are filled, and every placeholder in English exists in Bangla", () => {
  assert.equal(translate(en, "dash.greet", { name: "Nadia" }), "Hi, Nadia! Where to next?");
  for (const key of Object.keys(en) as Array<keyof typeof en>) {
    const names = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    assert.deepEqual(names(bn[key]), names(en[key]), key);
  }
});
