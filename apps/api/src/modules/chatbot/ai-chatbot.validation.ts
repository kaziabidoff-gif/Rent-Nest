// Feature: AI Chatbot Assistant (Maisha)
import { ChatbotError } from "./ai-chatbot.errors";

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_HISTORY_TURNS = 12;
/** Also the cap on replies, so a reply can always be sent back as history. */
export const MAX_TURN_LENGTH = 4000;

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type ChatRequest = { message: string; history: ChatTurn[] };

// Control characters except tab and newline.
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "").trim();
  return text && text.length <= max ? text : null;
}

/** Validates `{ message, history? }`. History comes from the browser, so it is conversation text and nothing more. */
export function parseChatRequest(body: unknown): ChatRequest {
  const input =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const issues: { field: string; message: string }[] = [];

  const message = readText(input.message, MAX_MESSAGE_LENGTH);
  if (message === null)
    issues.push({
      field: "message",
      message: `Message must be text of 1 to ${MAX_MESSAGE_LENGTH} characters.`,
    });

  const history: ChatTurn[] = [];
  const rawHistory = input.history ?? [];
  if (!Array.isArray(rawHistory) || rawHistory.length > MAX_HISTORY_TURNS) {
    issues.push({
      field: "history",
      message: `History must be a list of at most ${MAX_HISTORY_TURNS} messages.`,
    });
  } else {
    rawHistory.forEach((item: unknown, index) => {
      const turn = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      const content = readText(turn.content, MAX_TURN_LENGTH);
      if ((turn.role === "user" || turn.role === "assistant") && content !== null)
        history.push({ role: turn.role, content });
      else
        issues.push({
          field: `history[${index}]`,
          message: `Each message needs a role of "user" or "assistant" and 1 to ${MAX_TURN_LENGTH} characters of content.`,
        });
    });
  }

  if (message === null || issues.length)
    throw new ChatbotError(400, "VALIDATION_ERROR", "The message could not be read.", issues);
  // Gemini expects a conversation to open with the user.
  const firstUser = history.findIndex((turn) => turn.role === "user");
  return { message, history: firstUser === -1 ? [] : history.slice(firstUser) };
}
