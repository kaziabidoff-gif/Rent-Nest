import type { BookingUser } from "../auth/auth.require-user";
import { AvailabilityError } from "./availability.errors";

export function isVerifiedProvider(user: BookingUser) {
  return user.roles.includes("PROVIDER") && user.providerProfile?.verificationStatus === "VERIFIED";
}

export function requireProvider(user: BookingUser) {
  if (!user.roles.includes("PROVIDER"))
    throw new AvailabilityError(403, "FORBIDDEN", "A provider account is required.");
}
