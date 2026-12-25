import {
  NotificationType,
  Prisma,
  ProviderVerificationStatus,
  UserRole,
  type PrismaClient,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../listings/errors";
import {
  PRESIGNED_UPLOAD_TTL_SECONDS,
  r2Storage,
  type MediaStorage,
} from "../listings/media/r2-storage";
import { deriveHostStatus } from "./status";
import type { ApplicationInput } from "./validation";

/** Host application rules for the signed-in applicant (spec 11 §9.1). */
export function createHostService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  async function getApplication(userId: string) {
    const [profile, user] = await Promise.all([
      database.providerProfile.findUnique({ where: { userId } }),
      database.user.findUnique({ where: { id: userId }, select: { phone: true } }),
    ]);
    const status = deriveHostStatus(profile);
    const applied = profile && profile.submittedAt;
    return {
      status,
      notes: status === "REJECTED" ? (profile?.verificationNotes ?? null) : null,
      submittedAt: applied ? profile.submittedAt : null,
      reviewedAt: profile?.reviewedAt ?? null,
      phone: user?.phone ?? null,
      // Pre-fill data for the form and the status screen. The document itself is never returned.
      application:
        profile && (applied || profile.bio)
          ? {
              hostingTypes: profile.hostingTypes ?? [],
              bio: profile.bio,
              city: profile.city,
              area: profile.area,
              hasDocument: Boolean(profile.verificationDocumentKey),
            }
          : null,
    };
  }

  async function presignDocument(
    userId: string,
    input: { contentType: string; sizeBytes: number; extension: string },
  ) {
    if (!storage.isConfigured())
      throw new ListingServiceError(
        503,
        "STORAGE_NOT_CONFIGURED",
        "File uploads are not available right now.",
      );
    const storageKey = `verification/${userId}/${randomUUID()}.${input.extension}`;
    const uploadUrl = await storage.createPresignedPutUrl(
      storageKey,
      input.contentType,
      input.sizeBytes,
      PRESIGNED_UPLOAD_TTL_SECONDS,
    );
    return { uploadUrl, storageKey, expiresInSeconds: PRESIGNED_UPLOAD_TTL_SECONDS };
  }

  async function submit(userId: string, input: ApplicationInput) {
    if (input.documentKey) {
      if (!storage.isConfigured())
        throw new ListingServiceError(
          503,
          "STORAGE_NOT_CONFIGURED",
          "File uploads are not available right now.",
        );
      // The key was validated to be under the caller's prefix; make sure the file was actually uploaded.
      if (!(await storage.headObject(input.documentKey))) {
        throw new ListingServiceError(
          422,
          "DOCUMENT_NOT_UPLOADED",
          "The ID or photo has not finished uploading.",
        );
      }
    }
    try {
      await database.$transaction(async (transaction) => {
        const existing = await transaction.providerProfile.findUnique({ where: { userId } });
        if (existing?.verificationStatus === ProviderVerificationStatus.VERIFIED) {
          throw new ListingServiceError(
            409,
            "ALREADY_VERIFIED",
            "You are already an approved host.",
          );
        }
        if (
          existing?.verificationStatus === ProviderVerificationStatus.PENDING &&
          existing.submittedAt
        ) {
          throw new ListingServiceError(
            409,
            "APPLICATION_PENDING",
            "Your application is already under review.",
          );
        }
        const data = {
          hostingTypes: input.hostingTypes,
          bio: input.bio,
          city: input.city,
          area: input.area,
          verificationDocumentKey: input.documentKey ?? existing?.verificationDocumentKey ?? null,
          verificationStatus: ProviderVerificationStatus.PENDING,
          verificationNotes: null,
          verifiedAt: null,
          reviewedAt: null,
          submittedAt: new Date(),
        };
        await transaction.providerProfile.upsert({
          where: { userId },
          create: { userId, ...data },
          update: data,
        });
        await transaction.user.update({ where: { id: userId }, data: { phone: input.phone } });
        const admins = await transaction.user.findMany({
          where: { isActive: true, roles: { some: { role: UserRole.ADMIN } } },
          select: { id: true },
        });
        if (admins.length) {
          await transaction.notification.createMany({
            data: admins.map(({ id }) => ({
              userId: id,
              notificationType: NotificationType.SYSTEM,
              title: "New host application",
              message: "Someone applied to become a host. Review it under Host applications.",
              relatedEntityType: "PROVIDER_PROFILE",
              relatedEntityId: null,
            })),
          });
        }
      });
    } catch (error) {
      // Two simultaneous first submissions can race on the unique userId; the loser is a duplicate submit.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ListingServiceError(
          409,
          "APPLICATION_PENDING",
          "Your application is already under review.",
        );
      }
      throw error;
    }
    return getApplication(userId);
  }

  return { getApplication, presignDocument, submit };
}
