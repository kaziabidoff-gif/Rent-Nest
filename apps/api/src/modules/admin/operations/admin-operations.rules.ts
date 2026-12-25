import { AdminError } from "./admin-operations.errors";

export function validateAmenityName(value: unknown): string {
  if (typeof value !== "string" || value.trim().length < 2 || value.trim().length > 100)
    throw new AdminError(
      400,
      "INVALID_AMENITY",
      "Amenity name must be between 2 and 100 characters.",
    );
  return value.trim();
}

export function validateReportDecision(value: unknown): "RESOLVED" | "DISMISSED" {
  if (value !== "RESOLVED" && value !== "DISMISSED")
    throw new AdminError(400, "INVALID_DECISION", "Decision must be RESOLVED or DISMISSED.");
  return value;
}

export function validateListingDecision(value: unknown): "APPROVE" | "REJECT" {
  if (value !== "APPROVE" && value !== "REJECT")
    throw new AdminError(400, "INVALID_DECISION", "Decision must be APPROVE or REJECT.");
  return value;
}
