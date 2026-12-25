import {
  geminiEndpoint,
  geminiErrorReason,
  geminiModel,
  readGeminiApiKey,
  thinkingConfigFor,
} from "../../core/gemini";
import { AgreementError } from "./agreements.errors";
import { buildSystemInstruction, buildUserParts } from "./agreements.prompt";
import type { ListingFacts } from "./agreements.compare";
import type { AnalyzeRequest } from "./agreements.validation";

export const ANALYSIS_TIMEOUT_MS = 90_000;
type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
};

export function isGeminiConfigured(env: NodeJS.ProcessEnv = process.env) {
  return readGeminiApiKey(env) !== "";
}

const fail = (message: string): never => {
  throw new AgreementError(502, "AI_ANALYSIS_FAILED", message);
};

/** Sends the document to Gemini and returns the raw reply text. Never logs the document or the reply. */
export async function callGemini(
  request: AnalyzeRequest,
  listing: ListingFacts | undefined,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ text: string; model: string }> {
  const apiKey = readGeminiApiKey(env);
  if (!apiKey)
    throw new AgreementError(
      503,
      "AI_SERVICE_NOT_CONFIGURED",
      "Agreement analysis is unavailable because the AI service is not configured on the server.",
    );
  const model = geminiModel(env);
  const body = {
    systemInstruction: {
      parts: [{ text: buildSystemInstruction(request.perspective, request.outputLanguage) }],
    },
    contents: [{ role: "user", parts: buildUserParts(request.source, listing) }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
      thinkingConfig: thinkingConfigFor(model),
    },
  };
  let response: Response;
  try {
    response = await fetchImpl(geminiEndpoint(model), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ANALYSIS_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error(`[agreements] Gemini ${model} ${timedOut ? "timed out" : "network error"}`);
    return fail(
      timedOut
        ? "The analysis took too long. Please try again, or use a shorter document."
        : "The AI service could not be reached. Please try again.",
    );
  }
  if (!response.ok) {
    const reason = geminiErrorReason(await response.text().catch(() => ""), apiKey);
    console.error(`[agreements] Gemini ${model} HTTP ${response.status}: ${reason.slice(0, 200)}`);
    return fail(
      `The AI service returned an error (${response.status}). Please try again in a moment.`,
    );
  }
  const data = (await response.json().catch(() => null)) as GeminiResponse | null;
  const candidate = data?.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS")
    return fail(
      "The analysis was cut off because the document is very long. Try a shorter document.",
    );
  const text = candidate?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  if (!text.trim())
    return fail(
      data?.promptFeedback?.blockReason
        ? "The AI service declined to read this document."
        : "The AI service returned an empty answer. Please try again.",
    );
  return { text, model };
}
