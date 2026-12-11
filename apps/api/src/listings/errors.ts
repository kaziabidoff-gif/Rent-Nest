import type { Response } from "express";
import { AuthServiceError } from "../auth/user-service";

export type FieldIssue = { field: string; message: string };

export class ListingServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ValidationError extends Error {
  constructor(public readonly details: FieldIssue[]) {
    super("The request contains invalid data.");
  }
}

export function sendListingError(res: Response, error: unknown) {
  if (error instanceof ValidationError) {
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: error.message, details: error.details },
    });
  }
  if (error instanceof ListingServiceError || error instanceof AuthServiceError) {
    return res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } });
  }
  console.error("[listings] Unexpected error", error);
  return res.status(500).json({ success: false, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } });
}
