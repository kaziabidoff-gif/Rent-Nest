// Feature 4: Notifications, Calendar & Reminders (Maisha)
import type { Response } from "express";
import { AuthServiceError } from "../../core/errors";
import { ListingServiceError } from "../../core/errors";

export type FieldIssue = { field: string; message: string };

/** Expected, user-facing failures. Messages never contain an API key or an email address. */
export class Feature4Error extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: FieldIssue[],
  ) {
    super(message);
  }
}

export const emailNotConfigured = () =>
  new Feature4Error(
    503,
    "EMAIL_NOT_CONFIGURED",
    "Email alerts are not set up on this server. Reminders still work in the app.",
  );

/** PostgreSQL has no `reminders` table yet (Prisma P2021): the Feature 4 migration has not been applied. */
export function isMissingTable(error: unknown) {
  return error instanceof Error && (error as { code?: unknown }).code === "P2021";
}

export function sendFeature4Error(res: Response, caught: unknown) {
  const error = isMissingTable(caught)
    ? new Feature4Error(
        503,
        "REMINDERS_NOT_READY",
        "Reminders are not available yet: the Feature 4 database migration has not been applied.",
      )
    : caught;
  if (error instanceof Feature4Error) {
    return res.status(error.status).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
  }
  // Raised by the shared sign-in and notifications code that this feature reuses.
  if (error instanceof AuthServiceError || error instanceof ListingServiceError) {
    return res
      .status(error.statusCode)
      .json({ success: false, error: { code: error.code, message: error.message } });
  }
  console.error(
    "[feature4] Unexpected error:",
    error instanceof Error ? error.name : "unknown",
    (error as { code?: unknown } | null)?.code ?? "",
  );
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}
