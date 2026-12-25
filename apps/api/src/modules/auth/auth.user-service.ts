import { UserRole, type ProviderVerificationStatus } from "@prisma/client";
import { hideContacts } from "../../core/contact-filter";
import { clerkClient } from "@clerk/express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../core/db";
import { deriveHostStatus } from "../host/host.status";
import type { ApplicationUser } from "./auth.types";

import { AuthServiceError } from "../../core/errors";

export { AuthServiceError };

function toApplicationUser(user: {
  id: string;
  clerkUserId: string;
  email: string;
  firstName: string;
  lastName: string | null;
  profileImageUrl: string | null;
  isActive: boolean;
  roles: Array<{ role: UserRole }>;
  providerProfile?: {
    verificationStatus: ProviderVerificationStatus;
    submittedAt: Date | null;
  } | null;
}): ApplicationUser {
  if (!user.isActive) {
    throw new AuthServiceError(403, "INACTIVE_USER", "The application user is inactive.");
  }

  return {
    id: user.id,
    clerkUserId: user.clerkUserId,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    profileImageUrl: user.profileImageUrl,
    isActive: user.isActive,
    roles: user.roles.map(({ role }) => role),
    hostStatus: deriveHostStatus(user.providerProfile),
  };
}

const userInclude = {
  roles: { select: { role: true } },
  providerProfile: { select: { verificationStatus: true, submittedAt: true } },
} as const;

export async function getMappedUser(clerkUserId: string): Promise<ApplicationUser | null> {
  const user = await prisma.user.findUnique({ where: { clerkUserId }, include: userInclude });
  return user ? toApplicationUser(user) : null;
}

export async function bootstrapUser(clerkUserId: string): Promise<ApplicationUser> {
  const existing = await getMappedUser(clerkUserId);
  if (existing) return existing;

  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  // Prefer the primary address when it is verified; otherwise use any verified address.
  // Never fall back to an unverified address.
  const isVerified = (email: { verification: { status?: string | null } | null }) =>
    email.verification?.status === "verified";
  const primaryEmail = clerkUser.primaryEmailAddress;
  const verifiedEmail =
    (primaryEmail && isVerified(primaryEmail) ? primaryEmail.emailAddress : undefined) ??
    clerkUser.emailAddresses.find(isVerified)?.emailAddress;

  if (!verifiedEmail) {
    throw new AuthServiceError(422, "EMAIL_REQUIRED", "A verified email address is required.");
  }

  try {
    const user = await prisma.$transaction(async (transaction) => {
      const created = await transaction.user.create({
        data: {
          clerkUserId,
          email: verifiedEmail,
          // A display name is shown to strangers, so it may not carry a number or a link.
          firstName: hideContacts(clerkUser.firstName ?? "").text,
          lastName: clerkUser.lastName && hideContacts(clerkUser.lastName).text,
          profileImageUrl: clerkUser.imageUrl,
          roles: { create: { role: UserRole.CUSTOMER } },
        },
        include: userInclude,
      });
      return created;
    });

    return toApplicationUser(user);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const concurrentUser = await getMappedUser(clerkUserId);
      if (concurrentUser) return concurrentUser;
      throw new AuthServiceError(
        409,
        "EMAIL_CONFLICT",
        "The Clerk email is already linked to another user.",
      );
    }
    throw error;
  }
}
