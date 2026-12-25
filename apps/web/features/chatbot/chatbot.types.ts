export type ChatRole = "user" | "assistant";
export type ChatMessage = { id: number; role: ChatRole; content: string };
export type ChatTurn = Pick<ChatMessage, "role" | "content">;

/** Limits enforced by the API (apps/api/src/ai-chatbot/ai-chatbot.validation.ts). */
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_HISTORY_TURNS = 12;

/** One piece of a reply line: plain text, bold text or an internal link. */
export type Segment =
  { type: "text" | "bold"; text: string } | { type: "link"; text: string; href: string };
export type Block =
  { type: "paragraph"; segments: Segment[] } | { type: "list"; items: Segment[][] };

/** Sent on `window` by anything that wants the assistant to open. */
export const OPEN_CHATBOT = "rentnest:open-chatbot";
