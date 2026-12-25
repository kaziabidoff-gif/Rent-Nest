// Gemini helpers shared by the description generator, the chatbot and the agreement analyzer.
// gemini-config.ts is a second, stricter reader used by the review audit; the two answer differently for a missing key.

/**
 * Default model. The spec names gemini-2.5-flash, but Google now refuses it for new API keys (404 "no longer
 * available to new users") and recommends gemini-3.5-flash-lite, which was verified live on 2026-12-12.
 * Override with GEMINI_MODEL (e.g. GEMINI_MODEL=gemini-2.5-flash for keys that still have access).
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** Model names are restricted to safe characters because they are placed in the request URL. */
export function geminiModel(env: NodeJS.ProcessEnv = process.env) {
  const model = unquote(env.GEMINI_MODEL);
  return /^[a-z0-9][a-z0-9.-]{0,63}$/i.test(model) ? model : DEFAULT_GEMINI_MODEL;
}

export function geminiEndpoint(model: string) {
  return `${GEMINI_API_BASE}/${model}:generateContent`;
}

/** Trims whitespace and one pair of surrounding quotes, e.g. from Docker or a hand-written .env. */
function unquote(value: string | undefined) {
  return (value ?? "")
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim();
}

export function readGeminiApiKey(env: NodeJS.ProcessEnv = process.env) {
  return unquote(env.GEMINI_API_KEY);
}
/**
 * Thinking is kept to a minimum so the token budget goes to the answer (Bangla text uses many tokens) and replies
 * stay fast. Gemini 2.x takes thinkingBudget: 0; Gemini 3.x rejects that with a 400 and takes thinkingLevel instead.
 */
export function thinkingConfigFor(model: string) {
  return /^gemini-2\./i.test(model) ? { thinkingBudget: 0 } : { thinkingLevel: "minimal" };
}

type GeminiErrorBody = { error?: { code?: number; message?: string; status?: string } };

/** Pulls Gemini's own error message out of an error body; falls back to the raw text. Never includes the key. */
export function geminiErrorReason(rawBody: string, apiKey: string) {
  let reason = rawBody.trim();
  try {
    const parsed = JSON.parse(rawBody) as GeminiErrorBody;
    reason = parsed.error?.message?.trim() || parsed.error?.status || reason;
  } catch {
    /* not JSON: keep the raw text */
  }
  if (apiKey) reason = reason.split(apiKey).join("<redacted>");
  reason = reason.replace(/\s+/g, " ");
  return reason.length > 300 ? `${reason.slice(0, 297)}...` : reason;
}
