import type { UserRole } from "@prisma/client";
import type { Request } from "express";

export type ApplicationUser = {
  id: string;
  clerkUserId: string;
  email: string;
  firstName: string;
  lastName: string | null;
  profileImageUrl: string | null;
  isActive: boolean;
  roles: UserRole[];
};

export type AuthenticatedRequest = Request & {
  applicationUser?: ApplicationUser;
};
