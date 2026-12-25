import type { Response } from "express";

export class MessageError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function sendMessageError(res: Response, error: unknown) {
  if (error instanceof MessageError)
    return res
      .status(error.status)
      .json({ success: false, error: { code: error.code, message: error.message } });
  console.error("[messages] Unexpected error", error);
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}
