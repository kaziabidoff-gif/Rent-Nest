import { UserRole } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { ListingServiceError } from "../../core/errors";

async function providerFor(database: PrismaClient, clerkUserId: string) {
  const user = await database.user.findUnique({
    where: { clerkUserId },
    include: { roles: true, providerProfile: true },
  });
  if (
    !user ||
    !user.isActive ||
    !user.roles.some(({ role }) => role === UserRole.PROVIDER) ||
    !user.providerProfile ||
    user.providerProfile.verificationStatus !== "VERIFIED"
  )
    return null;
  return user.providerProfile;
}

export async function requireProvider(database: PrismaClient, clerkUserId: string) {
  const provider = await providerFor(database, clerkUserId);
  if (!provider)
    throw new ListingServiceError(
      403,
      "FORBIDDEN",
      "An active verified provider account is required.",
    );
  return provider;
}
