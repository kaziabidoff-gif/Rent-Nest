import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GEMINI_MODEL, geminiModel, readGeminiApiKey } from "./gemini-config";

test("Gemini config uses the supported default model and accepts a safe override", () => {
  assert.equal(geminiModel({}), DEFAULT_GEMINI_MODEL);
  assert.equal(geminiModel({ GEMINI_MODEL: " gemini-3.5-flash " }), "gemini-3.5-flash");
  assert.equal(geminiModel({ GEMINI_MODEL: "../unsafe" }), DEFAULT_GEMINI_MODEL);
});

test("Gemini API key is trimmed, unquoted, and missing keys return null", () => {
  assert.equal(readGeminiApiKey({ GEMINI_API_KEY: '  " secret-value "  ' }), "secret-value");
  assert.equal(readGeminiApiKey({ GEMINI_API_KEY: "  'secret-value'  " }), "secret-value");
  assert.equal(readGeminiApiKey({ GEMINI_API_KEY: "   " }), null);
  assert.equal(readGeminiApiKey({}), null);
});
