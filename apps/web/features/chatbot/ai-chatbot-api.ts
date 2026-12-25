// Feature: AI Chatbot Assistant (Maisha)
import { apiRequest, jsonBody } from "../../shared/api/client";
import { MAX_HISTORY_TURNS, type ChatTurn } from "./ai-chatbot-types";

/** Sends one message with the recent conversation. Public endpoint, so no token is needed. */
export async function sendChatMessage(message: string, history: ChatTurn[]): Promise<string> {
  const recent = history.slice(-MAX_HISTORY_TURNS).map(({ role, content }) => ({ role, content }));
  return (
    await apiRequest<{ reply: string }>("/api/chat", null, {
      method: "POST",
      body: jsonBody({ message, history: recent }),
    })
  ).reply;
}
