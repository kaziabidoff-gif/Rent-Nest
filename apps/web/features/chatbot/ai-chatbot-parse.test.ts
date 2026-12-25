// Feature: AI Chatbot Assistant (Maisha)
import test from "node:test";
import assert from "node:assert/strict";
import { parseReply, parseSegments } from "./ai-chatbot-parse";

const href = "/listings/11111111-1111-4111-8111-111111111111";

test("listing links, bare listing paths and bold text become segments", () => {
  assert.deepEqual(parseSegments(`See [Sunny flat](${href}) now`, "View"), [
    { type: "text", text: "See " },
    { type: "link", text: "Sunny flat", href },
    { type: "text", text: " now" },
  ]);
  assert.deepEqual(parseSegments(href, "View"), [{ type: "link", text: "View", href }]);
  assert.deepEqual(parseSegments(`**Rent** **[Sunny](${href})**`, "View"), [
    { type: "bold", text: "Rent" },
    { type: "text", text: " " },
    { type: "link", text: "Sunny", href },
  ]);
  assert.deepEqual(parseSegments(`[**Sunny**](${href})`, "View"), [
    { type: "link", text: "Sunny", href },
  ]);
});

test("outside and script links stay plain text", () => {
  for (const line of [
    "[x](https://evil.example)",
    "[x](//evil.example)",
    "[x](javascript:alert)",
    "[x](/\\evil.example)",
    "<b>x</b>",
  ]) {
    assert.deepEqual(parseSegments(line, "View"), [{ type: "text", text: line }]);
  }
});

test("bullets are grouped into lists between paragraphs", () => {
  const blocks = parseReply("Intro\n\n- one\n* two\nOutro", "View");
  assert.deepEqual(
    blocks.map((block) => block.type),
    ["paragraph", "list", "paragraph"],
  );
  assert.equal(blocks[1].type === "list" && blocks[1].items.length, 2);
  assert.deepEqual(parseReply("", "View"), []);
});
