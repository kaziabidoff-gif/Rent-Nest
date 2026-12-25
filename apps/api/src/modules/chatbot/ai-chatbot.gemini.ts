// Feature: AI Chatbot Assistant (Maisha)
import {
  geminiEndpoint,
  geminiErrorReason,
  geminiModel,
  readGeminiApiKey,
  thinkingConfigFor,
} from "../listings/ai-description/description-generator";
import { ChatbotError } from "./ai-chatbot.errors";
import { SYSTEM_PROMPT } from "./ai-chatbot.prompt";
import type { ChatRequest } from "./ai-chatbot.validation";

export const CHAT_TIMEOUT_MS = 30_000;
type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
};

export function requireGeminiKey(env: NodeJS.ProcessEnv = process.env) {
  const apiKey = readGeminiApiKey(env);
  if (!apiKey)
    throw new ChatbotError(
      503,
      "AI_SERVICE_NOT_CONFIGURED",
      "The AI assistant is unavailable because GEMINI_API_KEY is not configured on the API server.",
    );
  return apiKey;
}

export function buildChatBody(
  { message, history }: ChatRequest,
  listingBlock: string,
  model: string,
) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [
      ...history.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      })),
      { role: "user", parts: [{ text: listingBlock }, { text: `USER MESSAGE:\n${message}` }] },
    ],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 2048,
      thinkingConfig: thinkingConfigFor(model),
    },
  };
}

const fail = (message: string): never => {
  throw new ChatbotError(502, "AI_CHAT_FAILED", message);
};

/** Sends the conversation to Gemini and returns the raw reply. Never logs the conversation or the key. */
export async function callGemini(
  request: ChatRequest,
  listingBlock: string,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const apiKey = requireGeminiKey(env);
  const model = geminiModel(env);
  let response: Response;
  try {
    response = await fetchImpl(geminiEndpoint(model), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(buildChatBody(request, listingBlock, model)),
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error(`[ai-chatbot] Gemini ${model} ${timedOut ? "timed out" : "network error"}`);
    return fail(
      timedOut
        ? "The assistant took too long to answer. Please try again."
        : "The AI service could not be reached. Please try again.",
    );
  }
  if (!response.ok) {
    const reason = geminiErrorReason(await response.text().catch(() => ""), apiKey);
    console.error(`[ai-chatbot] Gemini ${model} HTTP ${response.status}: ${reason.slice(0, 200)}`);
    return fail(
      response.status === 429
        ? "The assistant is busy right now. Please try again in a minute."
        : `The AI service returned an error (${response.status}). Please try again in a moment.`,
    );
  }
  const data = (await response.json().catch(() => null)) as GeminiResponse | null;
  const candidate = data?.candidates?.[0];
  let text =
    candidate?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";
  // A reply cut off mid-line may end in half a link; keep the complete lines.
  if (candidate?.finishReason === "MAX_TOKENS" && text.includes("\n"))
    text = text.slice(0, text.lastIndexOf("\n")).trim();
  return text || fail("The assistant could not answer that. Please try rephrasing your question.");
}
