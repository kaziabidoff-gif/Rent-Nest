import { useRef, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { sendChatMessage } from "./chatbot.api";
import type { ChatMessage } from "./chatbot.types";

export type ErrorKey = "errorGeneric" | "errorUnavailable" | "errorRateLimited" | "errorNetwork";

function errorKey(error: unknown): ErrorKey {
  if (!(error instanceof ApiError)) return "errorGeneric";
  if (error.status === 0) return "errorNetwork";
  if (error.status === 429) return "errorRateLimited";
  return error.status === 503 ? "errorUnavailable" : "errorGeneric";
}

/** The conversation: what has been said, whether an answer is coming, and sending or retrying a question. */
export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const nextId = useRef(1);

  async function ask(question: ChatMessage, history: ChatMessage[]) {
    setMessages([...history, question]);
    setError(null);
    setSending(true);
    try {
      const reply = await sendChatMessage(question.content, history);
      setMessages([
        ...history,
        question,
        { id: nextId.current++, role: "assistant", content: reply },
      ]);
    } catch (caught) {
      setError(errorKey(caught));
    } finally {
      setSending(false);
    }
  }

  /** Returns false when there is nothing to send or an answer is still coming. */
  function send(text: string) {
    const content = text.trim();
    if (!content || sending) return false;
    void ask({ id: nextId.current++, role: "user", content }, messages);
    return true;
  }

  /** Asks the unanswered last question again. */
  function retry() {
    const question = messages.at(-1);
    if (question?.role !== "user" || sending) return false;
    void ask(question, messages.slice(0, -1));
    return true;
  }

  return { messages, sending, error, send, retry };
}
