import type { Response } from "express";

export type FieldIssue = { field: string; message: string };

/** This file has no database imports, so pure modules (and their unit tests) can use it. */
export class AuthServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ListingServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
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
    const details = error instanceof ListingServiceError ? error.details : undefined;
    return res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message, ...(details ? { details } : {}) },
    });
  }
  console.error("[listings] Unexpected error", error);
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}
