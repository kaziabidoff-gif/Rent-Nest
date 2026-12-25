import type { Response } from "express";
import { BookingError } from "./bookings.service";

/** Request parsing and error replies shared by the booking and seat routes. */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function sendError(res: Response, error: unknown) {
  if (error instanceof BookingError)
    return res
      .status(error.status)
      .json({ success: false, error: { code: error.code, message: error.message } });
  if (error instanceof Error && "code" in error && error.code === "P2002")
    return res.status(409).json({
      success: false,
      error: {
        code: "REQUEST_CONFLICT",
        message: "This booking request has already been submitted.",
      },
    });
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
}
export function parseDate(value: unknown) {
  return typeof value === "string" && value.length < 40 && !Number.isNaN(Date.parse(value))
    ? new Date(value)
    : null;
}
const MAX_EXTRA_IDS = 20;
/** null = not a valid list; an absent value means no optional extras were chosen. */
export function parseExtraIds(value: unknown): string[] | null {
  if (value === undefined || value === "") return [];
  const ids: unknown = typeof value === "string" ? value.split(",") : value;
  return Array.isArray(ids) &&
    ids.length <= MAX_EXTRA_IDS &&
    ids.every((id) => typeof id === "string" && uuidPattern.test(id))
    ? ids
    : null;
}
