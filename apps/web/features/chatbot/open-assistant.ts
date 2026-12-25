import { OPEN_CHATBOT } from "./chatbot.types";

/** Opens the assistant panel, and asks it something straight away when a question is given. */
export function openAssistant(question?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_CHATBOT, { detail: question ?? null }));
}
