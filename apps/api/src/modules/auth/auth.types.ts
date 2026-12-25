import type { UserRole } from "@prisma/client";
import type { Request } from "express";
import type { HostStatus } from "../host/host.status";

export type ApplicationUser = {
  id: string;
  clerkUserId: string;
  email: string;
  firstName: string;
  lastName: string | null;
  profileImageUrl: string | null;
  isActive: boolean;
  roles: UserRole[];
  /** Host application state, derived from the provider profile (spec 11 §9.1). */
  hostStatus: HostStatus;
};

export type AuthenticatedRequest = Request & {
  applicationUser?: ApplicationUser;
};
