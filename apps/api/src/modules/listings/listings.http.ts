import type { Response } from "express";
import { ListingServiceError } from "../../core/errors";

export function sendError(
  res: Response,
  error: unknown,
  fallback: { status: number; code: string; message: string },
) {
  const status = error instanceof ListingServiceError ? error.statusCode : fallback.status;
  const code = error instanceof ListingServiceError ? error.code : fallback.code;
  const message = error instanceof ListingServiceError ? error.message : fallback.message;
  const details = error instanceof ListingServiceError ? error.details : undefined;
  if (!(error instanceof ListingServiceError)) console.error(`[LISTINGS] ${fallback.code}:`, error);
  return res
    .status(status)
    .json({ success: false, error: { code, message, ...(details ? { details } : {}) } });
}

export function param(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}
