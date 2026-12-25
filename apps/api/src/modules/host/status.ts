import { ProviderVerificationStatus } from "@prisma/client";

/** What the host application looks like to its owner (spec 11 §9.1). */
export type HostStatus = "NONE" | "PENDING" | "VERIFIED" | "REJECTED";

type ProfileState =
  { verificationStatus: ProviderVerificationStatus; submittedAt: Date | null } | null | undefined;

/**
 * A profile is created automatically the first time anyone drafts a listing, so a PENDING or REJECTED
 * profile without `submittedAt` means "never applied" and reads as NONE. A VERIFIED profile is always VERIFIED.
 */
export function deriveHostStatus(profile: ProfileState): HostStatus {
  if (!profile) return "NONE";
  if (profile.verificationStatus === ProviderVerificationStatus.VERIFIED) return "VERIFIED";
  if (!profile.submittedAt) return "NONE";
  return profile.verificationStatus === ProviderVerificationStatus.REJECTED
    ? "REJECTED"
    : "PENDING";
}
