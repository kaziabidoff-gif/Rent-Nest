import {
  AiActivityStatus,
  AiFeatureType,
  BookingStatus,
  ListingType,
  NotificationType,
  ReviewModerationStatus,
  ReviewReportStatus,
  UserRole,
  VisitStatus,
  type Prisma,
} from "@prisma/client";
import { prisma } from "../../core/db";
import { geminiModel, readGeminiApiKey } from "../../core/gemini-config";
import type { BookingUser } from "../auth/auth.require-user";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage } from "../media/media.storage";
import {
  ReviewValidationError,
  buildRatingSummary,
  validateReviewInput,
  type ReviewSort,
} from "./reviews.rules";
import { auditReviewContent } from "./reviews.content-audit";
import { recordAudit } from "../admin/admin.audit";
/** Booked places are reviewed after a booking. Long-term homes are reviewed after a visit. */
const REVIEWABLE_TYPES: ListingType[] = ["SHORT_TERM", "EXPERIENCE"];
const publicWhere = {
  moderationStatus: ReviewModerationStatus.PUBLISHED,
  isVisible: true,
  deletedAt: null,
} as const;

export class ReviewError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function validateReview(
  rating: unknown,
  comment: unknown,
): { rating: number; comment: string } {
  try {
    return validateReviewInput(rating, comment);
  } catch (error) {
    if (error instanceof ReviewValidationError)
      throw new ReviewError(400, error.code, error.message);
    throw error;
  }
}

async function writeAuditLog(
  userId: string,
  listingId: string,
  reviewId: string,
  outputSummary: string,
  status: AiActivityStatus,
) {
  try {
    await prisma.aiActivityLog.create({
      data: {
        userId,
        listingId,
        featureType: AiFeatureType.CONTENT_AUDIT,
        inputReference: reviewId,
        outputSummary,
        status,
      },
    });
  } catch {
    console.error("[review-audit] Could not persist the Gemini audit activity.");
  }
}

async function auditReview(userId: string, listingId: string, reviewId: string, comment: string) {
  const apiKey = readGeminiApiKey();
  if (!apiKey) {
    await writeAuditLog(
      userId,
      listingId,
      reviewId,
      "AI moderation unavailable: GEMINI_API_KEY is not configured; manual review required.",
      AiActivityStatus.FAILED,
    );
    return { flagged: true, reason: "AI moderation unavailable; manual review required." };
  }
  try {
    const model = geminiModel();
    const { flagged, reason } = await auditReviewContent(comment, { apiKey, model });
    await writeAuditLog(
      userId,
      listingId,
      reviewId,
      flagged
        ? `Flagged for manual review: ${reason ?? "policy concern"}`
        : "No policy concern identified.",
      AiActivityStatus.SUCCESS,
    );
    return { flagged, reason };
  } catch {
    await writeAuditLog(
      userId,
      listingId,
      reviewId,
      "AI moderation request failed; manual review required.",
      AiActivityStatus.FAILED,
    );
    console.error("[review-audit] Gemini review moderation failed; review held for manual review.");
    return { flagged: true, reason: "AI moderation failed; manual review required." };
  }
}

function serializeReview(review: {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
  moderationStatus: ReviewModerationStatus;
  aiFlagReason?: string | null;
  moderationReason?: string | null;
  listing?: { id: string; title: string; media?: Array<{ fileUrl: string | null }> };
  reviewer?: { firstName: string; lastName: string | null };
}) {
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    moderationStatus: review.moderationStatus,
    aiFlagReason: review.aiFlagReason ?? null,
    moderationReason: review.moderationReason ?? null,
    listing: review.listing,
    reviewer: review.reviewer
      ? {
          displayName: [
            review.reviewer.firstName,
            review.reviewer.lastName?.[0] ? `${review.reviewer.lastName[0]}.` : null,
          ]
            .filter(Boolean)
            .join(" "),
        }
      : undefined,
  };
}

function serializePublicReview(review: {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
  reviewer: { firstName: string; lastName: string | null };
}) {
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    reviewer: {
      displayName: [
        review.reviewer.firstName,
        review.reviewer.lastName?.[0] ? `${review.reviewer.lastName[0]}.` : null,
      ]
        .filter(Boolean)
        .join(" "),
    },
  };
}

export async function getListingReviews(
  listingId: string,
  cursor?: string,
  limit = 10,
  sort: ReviewSort = "newest",
) {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!listing) throw new ReviewError(404, "LISTING_NOT_FOUND", "Published listing not found.");
  const where = { listingId, ...publicWhere };
  const orderByBySort: Record<ReviewSort, Prisma.ReviewOrderByWithRelationInput[]> = {
    newest: [{ createdAt: "desc" }, { id: "desc" }],
    oldest: [{ createdAt: "asc" }, { id: "asc" }],
    highest: [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    lowest: [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }],
  };
  const orderBy = orderByBySort[sort];
  const [aggregate, distribution, reviews] = await Promise.all([
    prisma.review.aggregate({ where, _sum: { rating: true }, _count: { _all: true } }),
    prisma.review.groupBy({ by: ["rating"], where, _count: { _all: true } }),
    prisma.review.findMany({
      where,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy,
      take: limit + 1,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
        moderationStatus: true,
        reviewer: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);
  const hasMore = reviews.length > limit;
  const page = reviews.slice(0, limit);
  return {
    summary: buildRatingSummary(
      aggregate._sum.rating ?? 0,
      aggregate._count._all,
      distribution.map((row) => ({ rating: row.rating, count: row._count._all })),
    ),
    reviews: page.map(serializePublicReview),
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}

/** The average over every published review of a host's listings. */
export async function getHostRating(userId: string) {
  const result = await prisma.review.aggregate({
    where: { ...publicWhere, listing: { provider: { userId } } },
    _avg: { rating: true },
    _count: true,
  });
  return { averageRating: result._avg.rating, totalReviews: result._count };
}

export async function getReviewEligibility(user: BookingUser, listingId: string) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new ReviewError(403, "FORBIDDEN", "A customer account is required.");
  const bookings = await prisma.booking.findMany({
    where: {
      customerId: user.id,
      listingId,
      status: BookingStatus.COMPLETED,
      listing: { listingType: { in: REVIEWABLE_TYPES } },
      review: null,
    },
    orderBy: { endAt: "desc" },
    select: { id: true, endAt: true },
  });
  const visits = await eligibleVisits(user.id, listingId);
  return { eligible: bookings.length > 0 || visits.length > 0, bookings, visits };
}

/** One visit review for each person and home, however many times they visited. */
async function eligibleVisits(customerId: string, listingId: string) {
  const reviewed = await prisma.review.findFirst({
    where: { reviewerId: customerId, listingId, visitId: { not: null }, deletedAt: null },
    select: { id: true },
  });
  if (reviewed) return [];
  const visits = await prisma.propertyVisit.findMany({
    where: {
      customerId,
      status: VisitStatus.COMPLETED,
      inquiry: { listingId },
      review: null,
    },
    orderBy: { scheduledAt: "desc" },
    select: { id: true, scheduledAt: true },
  });
  return visits.map((visit) => ({ id: visit.id, endAt: visit.scheduledAt }));
}

const reviewedListing = { select: { title: true, provider: { select: { userId: true } } } };

async function reviewableBooking(customerId: string, bookingId: string) {
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      customerId,
      status: BookingStatus.COMPLETED,
      listing: { listingType: { in: REVIEWABLE_TYPES }, status: "PUBLISHED" },
    },
    select: { id: true, listingId: true, listing: reviewedListing },
  });
  if (!booking)
    throw new ReviewError(
      403,
      "REVIEW_NOT_ELIGIBLE",
      "A completed booking for this listing is required.",
    );
  if (await prisma.review.findUnique({ where: { bookingId: booking.id }, select: { id: true } }))
    throw new ReviewError(409, "DUPLICATE_REVIEW", "You have already reviewed this booking.");
  return { link: { bookingId: booking.id }, ...booking };
}

async function reviewableVisit(customerId: string, visitId: string) {
  const visit = await prisma.propertyVisit.findFirst({
    where: {
      id: visitId,
      customerId,
      status: VisitStatus.COMPLETED,
      inquiry: { listing: { listingType: ListingType.LONG_TERM, status: "PUBLISHED" } },
    },
    select: { id: true, inquiry: { select: { listingId: true, listing: reviewedListing } } },
  });
  if (!visit)
    throw new ReviewError(
      403,
      "REVIEW_NOT_ELIGIBLE",
      "A completed visit to this home is required.",
    );
  const { listingId, listing } = visit.inquiry;
  if (!(await eligibleVisits(customerId, listingId)).length)
    throw new ReviewError(409, "DUPLICATE_REVIEW", "You have already reviewed this home.");
  return { link: { visitId: visit.id }, listingId, listing };
}

export async function createReview(
  user: BookingUser,
  input: { bookingId?: string; visitId?: string; rating: unknown; comment: unknown },
) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new ReviewError(403, "FORBIDDEN", "A customer account is required.");
  const { rating, comment } = validateReview(input.rating, input.comment);
  const stay = input.visitId
    ? await reviewableVisit(user.id, input.visitId)
    : await reviewableBooking(user.id, input.bookingId ?? "");
  const review = await prisma.review.create({
    data: {
      ...stay.link,
      listingId: stay.listingId,
      reviewerId: user.id,
      rating,
      comment,
      moderationStatus: ReviewModerationStatus.PENDING_REVIEW,
      isVisible: false,
    },
    select: { id: true },
  });
  const audit = await auditReview(user.id, stay.listingId, review.id, comment);
  const status = audit.flagged
    ? ReviewModerationStatus.PENDING_REVIEW
    : ReviewModerationStatus.PUBLISHED;
  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.review.update({
      where: { id: review.id },
      data: { moderationStatus: status, isVisible: !audit.flagged, aiFlagReason: audit.reason },
      include: {
        listing: { select: { id: true, title: true } },
        reviewer: { select: { firstName: true, lastName: true } },
      },
    });
    await tx.notification.create({
      data: {
        userId: user.id,
        title: audit.flagged ? "Review awaiting moderation" : "Review published",
        message: audit.flagged
          ? "Your review was sent to the moderation team for a manual decision."
          : `Your review of ${stay.listing.title} is now public.`,
        notificationType: NotificationType.REVIEW,
        relatedEntityType: "REVIEW",
        relatedEntityId: review.id,
      },
    });
    return updated;
  });
  return serializeReview(saved);
}

export async function listMyReviews(user: BookingUser) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new ReviewError(403, "FORBIDDEN", "A customer account is required.");
  const reviews = await prisma.review.findMany({
    where: { reviewerId: user.id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      listing: {
        select: {
          id: true,
          title: true,
          media: {
            where: { mediaType: "IMAGE", isPending: false },
            orderBy: [{ isPrimary: "desc" }, { displayOrder: "asc" }],
            take: 1,
          },
        },
      },
    },
  });
  const { presentMedia } = createMediaPresenter(r2Storage);
  return Promise.all(
    reviews.map(async (review) =>
      serializeReview({
        ...review,
        listing: {
          ...review.listing,
          media: await Promise.all(review.listing.media.map(presentMedia)),
        },
      }),
    ),
  );
}

async function ensureReviewOwner(user: BookingUser, reviewId: string) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new ReviewError(403, "FORBIDDEN", "A customer account is required.");
  const review = await prisma.review.findFirst({
    where: { id: reviewId, reviewerId: user.id, deletedAt: null },
    include: {
      booking: { select: { id: true, status: true } },
      visit: { select: { status: true } },
      listing: { select: { id: true, title: true } },
    },
  });
  if (!review) throw new ReviewError(404, "REVIEW_NOT_FOUND", "Review not found.");
  return review;
}

export async function editReview(
  user: BookingUser,
  reviewId: string,
  ratingValue: unknown,
  commentValue: unknown,
) {
  const review = await ensureReviewOwner(user, reviewId);
  const happened =
    review.booking?.status === BookingStatus.COMPLETED ||
    review.visit?.status === VisitStatus.COMPLETED;
  if (!happened)
    throw new ReviewError(
      409,
      "REVIEW_NOT_EDITABLE",
      "Only reviews of completed stays and visits can be edited.",
    );
  const { rating, comment } = validateReview(ratingValue, commentValue);
  const audit = await auditReview(user.id, review.listingId, review.id, comment);
  const status =
    audit.flagged || review.moderationStatus !== ReviewModerationStatus.PUBLISHED
      ? ReviewModerationStatus.PENDING_REVIEW
      : ReviewModerationStatus.PUBLISHED;
  const updated = await prisma.review.update({
    where: { id: review.id },
    data: {
      rating,
      comment,
      moderationStatus: status,
      isVisible: status === ReviewModerationStatus.PUBLISHED,
      aiFlagReason: audit.reason,
      moderationReason: null,
      moderatedById: null,
      moderatedAt: null,
    },
    include: {
      listing: { select: { id: true, title: true } },
      reviewer: { select: { firstName: true, lastName: true } },
    },
  });
  if (status === ReviewModerationStatus.PENDING_REVIEW)
    await prisma.notification.create({
      data: {
        userId: user.id,
        title: "Edited review awaiting moderation",
        message: "Your edited review was sent to the moderation team for a manual decision.",
        notificationType: NotificationType.REVIEW,
        relatedEntityType: "REVIEW",
        relatedEntityId: review.id,
      },
    });
  return serializeReview(updated);
}

export async function deleteReview(user: BookingUser, reviewId: string) {
  const review = await ensureReviewOwner(user, reviewId);
  await prisma.review.update({
    where: { id: review.id },
    data: { deletedAt: new Date(), isVisible: false },
  });
  return { deleted: true };
}

export async function reportReview(user: BookingUser, reviewId: string, reasonValue: unknown) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new ReviewError(403, "FORBIDDEN", "A customer account is required.");
  if (
    typeof reasonValue !== "string" ||
    reasonValue.trim().length < 5 ||
    reasonValue.trim().length > 1000
  )
    throw new ReviewError(
      400,
      "INVALID_REPORT",
      "Provide a report reason between 5 and 1000 characters.",
    );
  const review = await prisma.review.findFirst({
    where: { id: reviewId, ...publicWhere },
    select: { id: true, reviewerId: true },
  });
  if (!review) throw new ReviewError(404, "REVIEW_NOT_FOUND", "Published review not found.");
  if (review.reviewerId === user.id)
    throw new ReviewError(400, "SELF_REPORT", "You cannot report your own review.");
  return prisma.reviewReport.create({
    data: { reviewId, reporterId: user.id, reason: reasonValue.trim() },
  });
}

export async function listReviewModerationQueue(user: BookingUser) {
  if (!user.roles.includes(UserRole.ADMIN))
    throw new ReviewError(403, "FORBIDDEN", "An administrator account is required.");
  const [reviews, reports, failedAudits] = await Promise.all([
    prisma.review.findMany({
      where: { moderationStatus: ReviewModerationStatus.PENDING_REVIEW, deletedAt: null },
      orderBy: { createdAt: "asc" },
      include: {
        listing: { select: { id: true, title: true } },
        reviewer: { select: { firstName: true, lastName: true } },
        reports: {
          where: { status: ReviewReportStatus.OPEN },
          include: { reporter: { select: { firstName: true, lastName: true } } },
        },
      },
    }),
    prisma.reviewReport.findMany({
      where: { status: ReviewReportStatus.OPEN },
      orderBy: { createdAt: "asc" },
      include: {
        review: {
          include: {
            listing: { select: { id: true, title: true } },
            reviewer: { select: { firstName: true, lastName: true } },
          },
        },
        reporter: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.aiActivityLog.findMany({
      where: { featureType: AiFeatureType.CONTENT_AUDIT, inputReference: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { inputReference: true, outputSummary: true, createdAt: true, status: true },
    }),
  ]);
  const latestAudit = new Map<string, (typeof failedAudits)[number]>();
  for (const audit of failedAudits)
    if (audit.inputReference && !latestAudit.has(audit.inputReference))
      latestAudit.set(audit.inputReference, audit);
  const latestAuditFailures = [...latestAudit].filter(
    ([, audit]) => audit.status === AiActivityStatus.FAILED,
  );
  const affectedReviews = latestAuditFailures.length
    ? await prisma.review.findMany({
        where: {
          id: { in: latestAuditFailures.map(([id]) => id) },
          deletedAt: null,
          moderatedAt: null,
        },
        include: {
          listing: { select: { id: true, title: true } },
          reviewer: { select: { firstName: true, lastName: true } },
        },
      })
    : [];
  const auditFailures = affectedReviews.flatMap((review) => {
    const audit = latestAudit.get(review.id);
    return audit
      ? [
          {
            review: serializeReview(review),
            outputSummary: audit.outputSummary,
            createdAt: audit.createdAt,
          },
        ]
      : [];
  });
  return {
    reviews: reviews.map(serializeReview),
    reports: reports.map(({ review, reporter, ...report }) => ({
      ...report,
      reporter: {
        displayName: [
          reporter.firstName,
          reporter.lastName?.[0] ? `${reporter.lastName[0]}.` : null,
        ]
          .filter(Boolean)
          .join(" "),
      },
      review: serializeReview(review),
    })),
    auditFailures,
  };
}

export async function decideReviewModeration(
  user: BookingUser,
  reviewId: string,
  decision: unknown,
  reasonValue: unknown,
) {
  if (!user.roles.includes(UserRole.ADMIN))
    throw new ReviewError(403, "FORBIDDEN", "An administrator account is required.");
  if (decision !== "APPROVE" && decision !== "REJECT")
    throw new ReviewError(400, "INVALID_DECISION", "Decision must be APPROVE or REJECT.");
  const reason = typeof reasonValue === "string" ? reasonValue.trim().slice(0, 1000) : "";
  const review = await prisma.review.findFirst({
    where: { id: reviewId, deletedAt: null },
    include: { listing: { select: { title: true } } },
  });
  if (!review) throw new ReviewError(404, "REVIEW_NOT_FOUND", "Review not found.");
  const approved = decision === "APPROVE";
  const nextStatus = approved ? ReviewModerationStatus.PUBLISHED : ReviewModerationStatus.REJECTED;
  if (review.moderationStatus === nextStatus)
    throw new ReviewError(
      409,
      "REVIEW_ALREADY_DECIDED",
      "This review already has that moderation decision.",
    );
  const updated = await prisma.$transaction(async (tx) => {
    const decidedAt = new Date();
    const changed = await tx.review.updateMany({
      where: {
        id: reviewId,
        deletedAt: null,
        moderationStatus: review.moderationStatus,
        moderatedAt: review.moderatedAt,
      },
      data: {
        moderationStatus: nextStatus,
        isVisible: approved,
        moderatedById: user.id,
        moderatedAt: decidedAt,
        moderationReason: reason || null,
      },
    });
    if (changed.count !== 1)
      throw new ReviewError(
        409,
        "REVIEW_ALREADY_DECIDED",
        "This review was already handled by another administrator.",
      );
    const result = await tx.review.findUniqueOrThrow({
      where: { id: reviewId },
      include: {
        listing: { select: { id: true, title: true } },
        reviewer: { select: { firstName: true, lastName: true } },
      },
    });
    await tx.reviewReport.updateMany({
      where: { reviewId, status: ReviewReportStatus.OPEN },
      data: { status: ReviewReportStatus.RESOLVED },
    });
    await tx.notification.create({
      data: {
        userId: review.reviewerId,
        title: approved ? "Review approved" : "Review not published",
        message: approved
          ? `Your review of ${review.listing.title} has been approved and is public.`
          : `Your review of ${review.listing.title} was not approved.${reason ? ` Reason: ${reason}` : ""}`,
        notificationType: NotificationType.REVIEW,
        relatedEntityType: "REVIEW",
        relatedEntityId: reviewId,
      },
    });
    await recordAudit(tx, {
      adminId: user.id,
      action: approved ? "REVIEW_APPROVED" : "REVIEW_REJECTED",
      targetType: "REVIEW",
      targetId: reviewId,
      summary: `${approved ? "Approved" : "Rejected"} review for ${review.listing.title}`,
      metadata: {
        previousStatus: review.moderationStatus,
        status: nextStatus,
        ...(reason ? { reason } : {}),
      },
    });
    return result;
  });
  return serializeReview(updated);
}
