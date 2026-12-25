import {
  AiFeatureType,
  ListingStatus,
  ModerationDecision,
  PaymentStatus,
  PropertyType,
  ReviewReportStatus,
} from "@prisma/client";
import { prisma } from "../../../core/db";
import type { BookingUser } from "../../auth/auth.require-user";
import { AdminError } from "./admin-operations.errors";
import {
  validateAmenityName,
  validateListingDecision,
  validateReportDecision,
} from "./admin-operations.rules";
import { recordAudit } from "../admin.audit";

export async function listAdminBookings() {
  const [bookings, payments] = await Promise.all([
    prisma.booking.findMany({
      omit: { ticketCode: true },
      take: 200,
      orderBy: { createdAt: "desc" },
      include: {
        listing: { select: { id: true, title: true } },
        customer: { select: { email: true, firstName: true, lastName: true } },
        payments: {
          select: {
            id: true,
            amount: true,
            currency: true,
            status: true,
            paymentMethod: true,
            paymentType: true,
            createdAt: true,
            paidAt: true,
          },
        },
      },
    }),
    prisma.payment.findMany({
      take: 200,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { email: true, firstName: true, lastName: true } },
        booking: { select: { bookingReference: true, listing: { select: { title: true } } } },
        rentalAgreement: { select: { listing: { select: { title: true } } } },
        refunds: { select: { status: true, amount: true } },
      },
    }),
  ]);
  return {
    bookings: bookings.map((booking) => ({
      ...booking,
      totalPrice: booking.totalPrice.toString(),
      customer: {
        ...booking.customer,
        name: `${booking.customer.firstName} ${booking.customer.lastName ?? ""}`.trim(),
      },
      payments: booking.payments.map((payment) => ({
        ...payment,
        amount: payment.amount.toString(),
      })),
    })),
    payments: payments.map((payment) => ({
      ...payment,
      amount: payment.amount.toString(),
      customer: {
        ...payment.customer,
        name: `${payment.customer.firstName} ${payment.customer.lastName ?? ""}`.trim(),
      },
      refunds: payment.refunds.map((refund) => ({ ...refund, amount: refund.amount.toString() })),
    })),
  };
}

export async function listAdminReports() {
  const [reviewReports, cancellations] = await Promise.all([
    prisma.reviewReport.findMany({
      where: { status: ReviewReportStatus.OPEN },
      orderBy: { createdAt: "asc" },
      take: 200,
      include: {
        review: {
          select: {
            id: true,
            rating: true,
            comment: true,
            moderationStatus: true,
            listing: { select: { title: true } },
            reviewer: { select: { email: true } },
          },
        },
        reporter: { select: { email: true } },
      },
    }),
    // Cancelling finishes at once, so there is nothing to decide: this is the record of what was cancelled.
    prisma.bookingCancellation.findMany({
      where: { status: "COMPLETED" },
      orderBy: { requestedAt: "desc" },
      take: 200,
      include: {
        booking: {
          select: {
            id: true,
            bookingReference: true,
            status: true,
            listing: { select: { title: true } },
            customer: { select: { email: true } },
          },
        },
        requester: { select: { email: true } },
      },
    }),
  ]);
  return { reviewReports, cancellations };
}

export async function decideAdminReport(adminId: string, reportId: string, decision: unknown) {
  const validDecision = validateReportDecision(decision);
  return prisma.$transaction(async (tx) => {
    const report = await tx.reviewReport.findUnique({
      where: { id: reportId },
      select: { id: true, status: true, reason: true },
    });
    if (!report) throw new AdminError(404, "REPORT_NOT_FOUND", "Report not found.");
    if (report.status !== ReviewReportStatus.OPEN)
      throw new AdminError(409, "REPORT_ALREADY_DECIDED", "This report has already been decided.");
    const changed = await tx.reviewReport.updateMany({
      where: { id: reportId, status: ReviewReportStatus.OPEN },
      data: { status: validDecision },
    });
    if (changed.count !== 1)
      throw new AdminError(409, "REPORT_ALREADY_DECIDED", "This report has already been decided.");
    const result = await tx.reviewReport.findUniqueOrThrow({
      where: { id: reportId },
      select: { id: true, status: true, updatedAt: true },
    });
    await recordAudit(tx, {
      adminId,
      action: validDecision === "RESOLVED" ? "REPORT_RESOLVED" : "REPORT_DISMISSED",
      targetType: "REVIEW_REPORT",
      targetId: reportId,
      summary: `${validDecision === "RESOLVED" ? "Resolved" : "Dismissed"} review report`,
      metadata: { reason: report.reason },
    });
    return result;
  });
}

export async function listAdminTaxonomy() {
  const [amenities, cityGroups] = await Promise.all([
    prisma.amenity.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { listings: true } } },
    }),
    prisma.listing.groupBy({ by: ["city"], _count: { _all: true }, orderBy: { city: "asc" } }),
  ]);
  return {
    propertyTypes: Object.values(PropertyType),
    amenities: amenities.map(({ _count, ...amenity }) => ({
      ...amenity,
      listingCount: _count.listings,
    })),
    locations: cityGroups.map(({ city, _count }) => ({ city, listingCount: _count._all })),
  };
}

export async function createAdminAmenity(adminId: string, nameValue: unknown) {
  const name = validateAmenityName(nameValue);
  return prisma.$transaction(async (tx) => {
    const amenity = await tx.amenity.create({ data: { name }, select: { id: true, name: true } });
    await recordAudit(tx, {
      adminId,
      action: "AMENITY_CREATED",
      targetType: "AMENITY",
      targetId: amenity.id,
      summary: `Created amenity ${name}`,
    });
    return amenity;
  });
}

export async function deleteAdminAmenity(adminId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const amenity = await tx.amenity.findUnique({
      where: { id },
      select: { id: true, name: true, _count: { select: { listings: true } } },
    });
    if (!amenity) throw new AdminError(404, "AMENITY_NOT_FOUND", "Amenity not found.");
    if (amenity._count.listings)
      throw new AdminError(
        409,
        "AMENITY_IN_USE",
        "Remove this amenity from listings before deleting it.",
      );
    await tx.amenity.delete({ where: { id } });
    await recordAudit(tx, {
      adminId,
      action: "AMENITY_DELETED",
      targetType: "AMENITY",
      targetId: amenity.id,
      summary: `Deleted amenity ${amenity.name}`,
    });
    return { deleted: true };
  });
}

export async function listAdminContent() {
  const [listings, recentModeration, aiAudit] = await Promise.all([
    prisma.listing.findMany({
      where: { status: ListingStatus.PENDING_REVIEW },
      orderBy: { createdAt: "asc" },
      take: 200,
      include: {
        provider: {
          include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
        },
        media: { orderBy: { displayOrder: "asc" }, take: 1 },
      },
    }),
    prisma.moderationRecord.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: {
        listing: { select: { title: true } },
        admin: { select: { email: true, firstName: true, lastName: true } },
      },
    }),
    prisma.aiActivityLog.findMany({
      where: { featureType: AiFeatureType.CONTENT_AUDIT },
      take: 100,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        outputSummary: true,
        inputReference: true,
        createdAt: true,
        listing: { select: { id: true, title: true } },
      },
    }),
  ]);
  return {
    pendingListings: listings.map((listing) => ({
      id: listing.id,
      title: listing.title,
      description: listing.description,
      type: listing.listingType,
      propertyType: listing.propertyType,
      city: listing.city,
      area: listing.area,
      price: listing.price.toString(),
      status: listing.status,
      createdAt: listing.createdAt,
      provider: {
        id: listing.provider.user.id,
        name: `${listing.provider.user.firstName} ${listing.provider.user.lastName ?? ""}`.trim(),
        email: listing.provider.user.email,
        verificationStatus: listing.provider.verificationStatus,
      },
      media: listing.media.map(({ storageKey: _storageKey, ...media }) => media),
    })),
    recentModeration,
    aiAudit,
  };
}

export async function decideAdminListing(
  user: BookingUser,
  listingId: string,
  decision: unknown,
  reasonValue: unknown,
) {
  const validDecision = validateListingDecision(decision);
  const reason = typeof reasonValue === "string" ? reasonValue.trim().slice(0, 1000) : "";
  const decisionValue =
    validDecision === "APPROVE" ? ModerationDecision.APPROVED : ModerationDecision.REJECTED;
  return prisma.$transaction(async (tx) => {
    const listing = await tx.listing.findFirst({
      where: { id: listingId, status: ListingStatus.PENDING_REVIEW },
      select: { id: true },
    });
    if (!listing) throw new AdminError(404, "LISTING_NOT_PENDING", "Pending listing not found.");
    await tx.listing.update({
      where: { id: listingId },
      data: {
        status: validDecision === "APPROVE" ? ListingStatus.PUBLISHED : ListingStatus.REJECTED,
        publishedAt: validDecision === "APPROVE" ? new Date() : null,
        ...(validDecision === "APPROVE" ? { availabilityConfirmedAt: new Date() } : {}),
      },
    });
    await tx.moderationRecord.create({
      data: { listingId, adminId: user.id, decision: decisionValue, reason: reason || null },
    });
    await recordAudit(tx, {
      adminId: user.id,
      action: validDecision === "APPROVE" ? "LISTING_APPROVED" : "LISTING_REJECTED",
      targetType: "LISTING",
      targetId: listingId,
      summary: `${validDecision === "APPROVE" ? "Approved" : "Rejected"} listing`,
      metadata: {
        status: validDecision === "APPROVE" ? ListingStatus.PUBLISHED : ListingStatus.REJECTED,
        ...(reason ? { reason } : {}),
      },
    });
    return { id: listingId, decision: decisionValue };
  });
}

export async function getAdminSettingsStatus() {
  let database = "disconnected";
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "connected";
  } catch {
    /* report status only */
  }
  return {
    application: { name: "Rent & Nest", environment: process.env.NODE_ENV ?? "development" },
    services: {
      database,
      authentication: process.env.CLERK_SECRET_KEY ? "configured" : "missing configuration",
      geminiContentAudit: process.env.GEMINI_API_KEY
        ? "configured"
        : "not configured (reviews require manual moderation until automated audit is configured)",
      googleRoutesMatching: process.env.GOOGLE_MAPS_API_KEY
        ? "configured"
        : "not configured (live commute matching is unavailable)",
    },
    policies: {
      listingApproval: "Admin approval required for listings in pending review.",
      reviewAuditFailure:
        "Reviews are held for manual moderation when automated content audit is unavailable.",
    },
  };
}
