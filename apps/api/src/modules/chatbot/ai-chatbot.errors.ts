// Feature: AI Chatbot Assistant (Maisha)
import type { Response } from "express";

/** Expected, user-facing failures. Messages never contain the conversation. */
export class ChatbotError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export function sendChatbotError(res: Response, error: unknown) {
  if (error instanceof ChatbotError) {
    return res.status(error.status).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
  }
  console.error("[ai-chatbot] Unexpected error:", error instanceof Error ? error.name : "unknown");
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}
