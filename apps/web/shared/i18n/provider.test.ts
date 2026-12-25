import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, useState, type ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { en } from "./en";
import { I18nProvider, useT } from "./provider";

test("useT gives the same t on every render, so effects that depend on it do not loop", () => {
  const seen: unknown[] = [];
  function Probe() {
    const [renders, setRenders] = useState(1);
    seen.push(useT().t);
    if (renders < 2) setRenders(2);
    return null;
  }
  const props = { lang: "en", dict: en } as ComponentProps<typeof I18nProvider>;
  renderToString(createElement(I18nProvider, props, createElement(Probe)));
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
});
