import { ListingReportStatus, ListingStatus, NotificationType, Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { ListingServiceError } from "../../core/errors";
import { isUuid } from "../../core/uuid";
import { recordAudit } from "../admin/admin.audit";

const MIN_REASON = 10;
const MAX_REASON = 1000;

function readReason(value: unknown) {
  const reason = typeof value === "string" ? value.trim() : "";
  if (reason.length < MIN_REASON || reason.length > MAX_REASON)
    throw new ListingServiceError(
      400,
      "VALIDATION_ERROR",
      `Say what is wrong in ${MIN_REASON} to ${MAX_REASON} characters.`,
    );
  return reason;
}

export function createListingReportsService(database: PrismaClient) {
  return {
    async report(clerkUserId: string, listingId: unknown, reasonValue: unknown) {
      const reason = readReason(reasonValue);
      const user = await database.user.findUnique({
        where: { clerkUserId },
        select: { id: true, isActive: true },
      });
      if (!user?.isActive)
        throw new ListingServiceError(403, "FORBIDDEN", "An active account is required.");
      const listing = isUuid(listingId)
        ? await database.listing.findFirst({
            where: { id: listingId as string, status: ListingStatus.PUBLISHED },
            select: { id: true, provider: { select: { userId: true } } },
          })
        : null;
      if (!listing) throw new ListingServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
      if (listing.provider.userId === user.id)
        throw new ListingServiceError(409, "OWN_LISTING", "You cannot report your own listing.");
      try {
        const report = await database.listingReport.create({
          data: { listingId: listing.id, reporterId: user.id, reason },
          select: { id: true },
        });
        return { id: report.id };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
          throw new ListingServiceError(
            409,
            "ALREADY_REPORTED",
            "You have already reported this listing.",
          );
        throw error;
      }
    },

    listOpen() {
      return database.listingReport.findMany({
        where: { status: ListingReportStatus.OPEN },
        orderBy: { createdAt: "asc" },
        take: 100,
        select: {
          id: true,
          reason: true,
          createdAt: true,
          listing: { select: { id: true, title: true, status: true } },
          reporter: { select: { email: true } },
        },
      });
    },

    /** Hiding answers every open report about that listing at once. */
    async decide(adminId: string, reportId: string, decision: unknown) {
      if (decision !== "HIDE" && decision !== "DISMISS")
        throw new ListingServiceError(400, "VALIDATION_ERROR", "Choose HIDE or DISMISS.");
      return database.$transaction(async (transaction) => {
        const report = isUuid(reportId)
          ? await transaction.listingReport.findFirst({
              where: { id: reportId, status: ListingReportStatus.OPEN },
              select: {
                listing: {
                  select: { id: true, title: true, provider: { select: { userId: true } } },
                },
              },
            })
          : null;
        if (!report)
          throw new ListingServiceError(404, "REPORT_NOT_FOUND", "Open report not found.");
        const { listing } = report;
        const hide = decision === "HIDE";
        await transaction.listingReport.updateMany({
          where: hide
            ? { listingId: listing.id, status: ListingReportStatus.OPEN }
            : { id: reportId },
          data: {
            status: hide ? ListingReportStatus.RESOLVED : ListingReportStatus.DISMISSED,
            resolvedAt: new Date(),
          },
        });
        if (hide) {
          await transaction.listing.update({
            where: { id: listing.id },
            data: { status: ListingStatus.HIDDEN },
          });
          await transaction.notification.create({
            data: {
              userId: listing.provider.userId,
              notificationType: NotificationType.LISTING,
              title: `"${listing.title}" was hidden`.slice(0, 191),
              message: "An administrator hid your listing after a report. Contact support.",
              relatedEntityType: "LISTING",
              relatedEntityId: listing.id,
            },
          });
        }
        await recordAudit(transaction, {
          adminId,
          action: hide ? "LISTING_HIDDEN" : "REPORT_DISMISSED",
          targetType: "LISTING_REPORT",
          targetId: reportId,
          summary: `${hide ? "Hid" : "Dismissed a report about"} listing "${listing.title}"`,
        });
        return { id: reportId, decision };
      });
    },
  };
}
