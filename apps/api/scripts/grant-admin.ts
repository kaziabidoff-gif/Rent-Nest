/**
 * Grants the ADMIN role to an existing Rent & Nest user, looked up by email.
 *
 *   pnpm --filter @rent-nest/api admin:grant someone@example.com
 *
 * Used once to create the first admin; after that, admins manage roles from the dashboard.
 * The user must have signed in at least once so their application user exists.
 * Safe to re-run: an existing ADMIN role is left as is. The email is never stored in code.
 */
import "dotenv/config";
import { UserRole } from "@prisma/client";
import { prisma } from "../src/core/db";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Usage: pnpm --filter @rent-nest/api admin:grant <email>");
    process.exitCode = 1;
    return;
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    include: { roles: true },
  });
  if (!user) {
    console.error(
      `No Rent & Nest user has the email ${email}. Sign in to the app once with that account, then run this again.`,
    );
    process.exitCode = 1;
    return;
  }
  if (!user.isActive) {
    console.error(`${email} is deactivated. Reactivate the account before granting admin.`);
    process.exitCode = 1;
    return;
  }

  if (user.roles.some(({ role }) => role === UserRole.ADMIN)) {
    console.log(`${email} is already an admin. Nothing changed.`);
    return;
  }
  await prisma.userRoleAssignment.create({ data: { userId: user.id, role: UserRole.ADMIN } });
  console.log(`Granted ADMIN to ${email}. Sign out and back in on the web app to see Admin mode.`);
}

main()
  .catch((error: unknown) => {
    console.error("Granting admin failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
