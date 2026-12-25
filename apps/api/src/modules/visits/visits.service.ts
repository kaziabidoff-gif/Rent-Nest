import { NotificationType, Prisma, UserRole, VisitStatus } from "@prisma/client";
import { MAX_ADVANCE_DAYS, VISIT_SLOT_MINUTES } from "../availability/availability.engine-config";
import { hasAnyHours, weeklyWindows } from "../availability/availability.rules";
import { latestBookableStart, validateSlotSpan } from "../availability/availability.slots";
import { prisma } from "../../core/db";
import type { BookingUser } from "../auth/auth.require-user";
import { isBlocked } from "../messages/messages.blocks";
import { addToChat } from "../messages/messages.deliver";
import { findOpenInquiry } from "../inquiries/inquiries.service";
import { ADDRESS_VISIT_STATUSES } from "../listings/listings.address";
import { serializeMedia } from "../listings/listings.serializers";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage } from "../media/media.storage";

const { presentMedia } = createMediaPresenter(r2Storage);

const VISIT_DURATION_MS = 60 * 60 * 1000;
const reservingStatuses: VisitStatus[] = [
  VisitStatus.REQUESTED,
  VisitStatus.APPROVED,
  VisitStatus.RESCHEDULE_REQUESTED,
  VisitStatus.RESCHEDULE_PROPOSED,
  VisitStatus.CANCELLATION_REQUESTED,
];

export class VisitError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const visitInclude = {
  inquiry: {
    select: {
      id: true,
      listing: {
        select: {
          id: true,
          title: true,
          address: true,
          city: true,
          area: true,
          media: {
            where: { mediaType: "IMAGE" as const, isPending: false },
            orderBy: [
              { isPrimary: "desc" as const },
              { displayOrder: "asc" as const },
              { createdAt: "asc" as const },
            ],
            take: 1,
          },
        },
      },
    },
  },
  customer: { select: { id: true, firstName: true, lastName: true } },
  provider: { select: { id: true, firstName: true, lastName: true } },
  events: { orderBy: { createdAt: "asc" as const } },
};
type VisitResult = Prisma.PropertyVisitGetPayload<{ include: typeof visitInclude }>;
function serializeVisit(visit: VisitResult) {
  const {
    customerId: _customerId,
    providerId: _providerId,
    requestKey: _requestKey,
    proposalPreviousStatus: _proposalPreviousStatus,
    cancellationPreviousStatus: _cancellationPreviousStatus,
    inquiry,
    customer,
    provider,
    events,
    ...data
  } = visit;
  return {
    ...data,
    inquiry: {
      id: inquiry.id,
      listing: {
        id: inquiry.listing.id,
        title: inquiry.listing.title,
        city: inquiry.listing.city,
        area: inquiry.listing.area,
        // Shown once the owner has approved the visit.
        address: ADDRESS_VISIT_STATUSES.includes(data.status) ? inquiry.listing.address : null,
        media: inquiry.listing.media.map(serializeMedia),
      },
    },
    customer: { firstName: customer.firstName, lastName: customer.lastName },
    provider: { firstName: provider.firstName, lastName: provider.lastName },
    events: events.map(({ actorId: _actorId, ...event }) => event),
  };
}
function isVerifiedProvider(user: BookingUser) {
  return (
    user.roles.includes(UserRole.PROVIDER) &&
    user.providerProfile?.verificationStatus === "VERIFIED"
  );
}
function hoursLater(date: Date) {
  return new Date(date.getTime() + VISIT_DURATION_MS);
}
function assertFuture(date: Date) {
  if (!Number.isFinite(date.getTime()) || date <= new Date())
    throw new VisitError(400, "VALIDATION_ERROR", "Choose a future visit time.");
}

async function lockProviderSchedule(tx: Prisma.TransactionClient, providerId: string) {
  // $executeRaw, not $queryRaw: the lock function returns `void`, which the pg adapter cannot read back as a result set.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(0, hashtext(${providerId}))`;
}

async function assertSlotAvailable(
  tx: Prisma.TransactionClient,
  providerId: string,
  startAt: Date,
  excludeVisitId?: string,
) {
  assertFuture(startAt);
  const endAt = hoursLater(startAt);
  const earliestStart = new Date(startAt.getTime() - VISIT_DURATION_MS);
  const conflict = await tx.propertyVisit.findFirst({
    where: {
      providerId,
      status: { in: reservingStatuses },
      ...(excludeVisitId ? { id: { not: excludeVisitId } } : {}),
      OR: [
        { scheduledAt: { lt: endAt, gt: earliestStart } },
        { proposedAt: { lt: endAt, gt: earliestStart } },
      ],
    },
    select: { id: true },
  });
  if (conflict)
    throw new VisitError(
      409,
      "VISIT_TIME_UNAVAILABLE",
      "The provider already has a visit during this one-hour period.",
    );
}

async function checkListingSlot(listingId: string, startAt: Date) {
  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      listingType: "LONG_TERM",
      status: "PUBLISHED",
      longTermDetails: { isNot: null },
    },
    include: {
      provider: true,
      availabilityRules: true,
      blockedPeriods: { where: { startAt: { lt: hoursLater(startAt) }, endAt: { gt: startAt } } },
    },
  });
  if (!listing)
    throw new VisitError(404, "LISTING_NOT_FOUND", "Published long-term listing not found.");
  if (listing.provider.verificationStatus !== "VERIFIED")
    throw new VisitError(
      409,
      "PROVIDER_NOT_VERIFIED",
      "This provider is not eligible to schedule visits.",
    );
  const weekly = weeklyWindows(listing.availabilityRules);
  if (!hasAnyHours(weekly))
    throw new VisitError(
      409,
      "VISIT_TIME_UNAVAILABLE",
      "The host has not opened visiting hours for this listing yet.",
    );
  if (startAt > latestBookableStart(new Date()))
    throw new VisitError(
      400,
      "VALIDATION_ERROR",
      `Visits can be requested up to ${MAX_ADVANCE_DAYS} days ahead.`,
    );
  const scheduleProblem = validateSlotSpan(
    startAt,
    hoursLater(startAt),
    weekly,
    VISIT_SLOT_MINUTES,
    true,
  );
  if (scheduleProblem) throw new VisitError(409, "VISIT_TIME_UNAVAILABLE", scheduleProblem);
  if (listing.blockedPeriods.length)
    throw new VisitError(409, "VISIT_TIME_UNAVAILABLE", "The listing is blocked during that time.");
  return listing;
}

export async function checkVisitAvailability(listingId: string, startAt: Date) {
  const listing = await checkListingSlot(listingId, startAt);
  try {
    await prisma.$transaction(async (tx) => {
      await lockProviderSchedule(tx, listing.provider.userId);
      await assertSlotAvailable(tx, listing.provider.userId, startAt);
    });
    return { available: true, durationMinutes: 60, timezone: "Asia/Dhaka" };
  } catch (error) {
    if (error instanceof VisitError)
      return {
        available: false,
        reason: error.message,
        durationMinutes: 60,
        timezone: "Asia/Dhaka",
      };
    throw error;
  }
}

/** A visit needs an inquiry, so it reuses the open one. A new request shows up in the chat unless one of them blocked the other. */
async function openVisitInquiry(
  tx: Prisma.TransactionClient,
  customerId: string,
  listing: { id: string; provider: { userId: string } },
  notes: string | undefined,
) {
  const open = await findOpenInquiry(tx, customerId, listing.id);
  if (open) return open;
  const message = notes?.trim() || "Property visit request";
  const inquiry = await tx.rentalInquiry.create({
    data: { listingId: listing.id, customerId, message },
  });
  const hostId = listing.provider.userId;
  if (!(await isBlocked(customerId, hostId)))
    await addToChat(
      tx,
      { guestId: customerId, hostId, listingId: listing.id },
      { senderId: customerId, message, inquiryId: inquiry.id },
    );
  return inquiry;
}

export async function createVisit(
  user: BookingUser,
  input: {
    listingId: string;
    inquiryId?: string;
    scheduledAt: Date;
    notes?: string;
    requestKey?: string;
  },
) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new VisitError(403, "FORBIDDEN", "A customer role is required to request a visit.");
  if (input.requestKey) {
    const existing = await prisma.propertyVisit.findUnique({
      where: { requestKey: input.requestKey },
      include: visitInclude,
    });
    if (existing) {
      if (existing.customerId !== user.id)
        throw new VisitError(409, "REQUEST_CONFLICT", "This request key has already been used.");
      return serializeVisit(existing);
    }
  }
  const listing = await checkListingSlot(input.listingId, input.scheduledAt);
  const inquiry = input.inquiryId
    ? await prisma.rentalInquiry.findFirst({
        where: {
          id: input.inquiryId,
          listingId: listing.id,
          customerId: user.id,
          status: { not: "CLOSED" },
        },
      })
    : null;
  if (input.inquiryId && !inquiry)
    throw new VisitError(
      404,
      "INQUIRY_NOT_FOUND",
      "An open inquiry for this listing was not found.",
    );
  try {
    return await prisma.$transaction(async (tx) => {
      await lockProviderSchedule(tx, listing.provider.userId);
      await assertSlotAvailable(tx, listing.provider.userId, input.scheduledAt);
      const linkedInquiry = inquiry ?? (await openVisitInquiry(tx, user.id, listing, input.notes));
      const visit = await tx.propertyVisit.create({
        data: {
          requestKey: input.requestKey,
          inquiryId: linkedInquiry.id,
          customerId: user.id,
          providerId: listing.provider.userId,
          scheduledAt: input.scheduledAt,
          notes: input.notes ?? null,
        },
        include: visitInclude,
      });
      await tx.propertyVisitEvent.create({
        data: {
          visitId: visit.id,
          actorId: user.id,
          toStatus: VisitStatus.REQUESTED,
          scheduledAt: visit.scheduledAt,
          message: input.notes ?? null,
        },
      });
      await tx.notification.create({
        data: {
          userId: listing.provider.userId,
          title: "Property visit requested",
          message: `A customer requested a visit to ${listing.title}.`,
          notificationType: NotificationType.VISIT,
          relatedEntityType: "VISIT",
          relatedEntityId: visit.id,
        },
      });
      return serializeVisit(visit);
    });
  } catch (error) {
    if (
      input.requestKey &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const retried = await prisma.propertyVisit.findUnique({
        where: { requestKey: input.requestKey },
        include: visitInclude,
      });
      if (retried?.customerId === user.id) return serializeVisit(retried);
    }
    throw error;
  }
}

export async function presentVisit(visit: VisitResult, mediaPresenter = presentMedia) {
  const serialized = serializeVisit(visit);
  const media = await Promise.all(visit.inquiry.listing.media.map(mediaPresenter));
  return {
    ...serialized,
    inquiry: { ...serialized.inquiry, listing: { ...serialized.inquiry.listing, media } },
  };
}

export async function listVisits(user: BookingUser, providerView = false) {
  if (providerView && !isVerifiedProvider(user))
    throw new VisitError(403, "FORBIDDEN", "A verified provider account is required.");
  if (!providerView && !user.roles.includes(UserRole.CUSTOMER))
    throw new VisitError(403, "FORBIDDEN", "A customer role is required.");
  const visits = await prisma.propertyVisit.findMany({
    where: providerView ? { providerId: user.id } : { customerId: user.id },
    include: visitInclude,
    orderBy: { scheduledAt: "asc" },
    take: 100,
  });
  return Promise.all(visits.map((visit) => presentVisit(visit)));
}

async function getOwnedVisit(user: BookingUser, id: string) {
  const visit = await prisma.propertyVisit.findUnique({
    where: { id },
    include: {
      ...visitInclude,
      inquiry: {
        select: {
          id: true,
          customerId: true,
          listing: {
            select: {
              id: true,
              title: true,
              address: true,
              city: true,
              area: true,
              media: {
                where: { mediaType: "IMAGE" as const, isPending: false },
                orderBy: [
                  { isPrimary: "desc" as const },
                  { displayOrder: "asc" as const },
                  { createdAt: "asc" as const },
                ],
                take: 1,
              },
              availabilityRules: true,
              provider: { select: { userId: true } },
            },
          },
        },
      },
    },
  });
  if (
    !visit ||
    (visit.customerId !== user.id && visit.providerId !== user.id) ||
    (visit.customerId === user.id && !user.roles.includes(UserRole.CUSTOMER)) ||
    (visit.providerId === user.id && visit.customerId !== user.id && !isVerifiedProvider(user))
  )
    throw new VisitError(404, "VISIT_NOT_FOUND", "Visit not found.");
  return visit;
}

export async function getVisit(user: BookingUser, id: string) {
  return presentVisit(await getOwnedVisit(user, id));
}

async function recordEvent(
  tx: Prisma.TransactionClient,
  input: {
    visitId: string;
    actorId: string;
    fromStatus: VisitStatus;
    toStatus: VisitStatus;
    scheduledAt: Date;
    proposedAt?: Date | null;
    message?: string;
  },
) {
  await tx.propertyVisitEvent.create({
    data: { ...input, proposedAt: input.proposedAt ?? null, message: input.message ?? null },
  });
}

export async function providerVisitAction(
  user: BookingUser,
  id: string,
  action:
    "approve" | "reject" | "propose" | "complete" | "approve-cancellation" | "reject-cancellation",
  input: { proposedAt?: Date; message?: string } = {},
) {
  if (!isVerifiedProvider(user))
    throw new VisitError(403, "FORBIDDEN", "A verified provider account is required.");
  const current = await getOwnedVisit(user, id);
  if (current.providerId !== user.id)
    throw new VisitError(404, "VISIT_NOT_FOUND", "Visit not found.");
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    let status: VisitStatus;
    let scheduledAt = current.scheduledAt;
    let proposedAt: Date | null = current.proposedAt;
    if (
      action === "approve" &&
      current.status === VisitStatus.REQUESTED &&
      current.scheduledAt > now
    )
      status = VisitStatus.APPROVED;
    else if (action === "reject" && current.status === VisitStatus.REQUESTED)
      status = VisitStatus.REJECTED;
    else if (action === "approve" && current.status === VisitStatus.RESCHEDULE_REQUESTED) {
      if (!current.proposedAt)
        throw new VisitError(
          409,
          "VISIT_STATE_CONFLICT",
          "The customer has not supplied a proposed time.",
        );
      await checkListingSlot(current.inquiry.listing.id, current.proposedAt);
      await lockProviderSchedule(tx, current.providerId);
      await assertSlotAvailable(tx, current.providerId, current.proposedAt, id);
      scheduledAt = current.proposedAt;
      proposedAt = null;
      status = VisitStatus.APPROVED;
    } else if (action === "reject" && current.status === VisitStatus.RESCHEDULE_REQUESTED) {
      proposedAt = null;
      status = VisitStatus.APPROVED;
    } else if (
      action === "propose" &&
      (current.status === VisitStatus.REQUESTED ||
        current.status === VisitStatus.RESCHEDULE_REQUESTED)
    ) {
      if (!input.proposedAt)
        throw new VisitError(400, "VALIDATION_ERROR", "A proposedAt date is required.");
      await checkListingSlot(current.inquiry.listing.id, input.proposedAt);
      await lockProviderSchedule(tx, current.providerId);
      await assertSlotAvailable(tx, current.providerId, input.proposedAt, id);
      proposedAt = input.proposedAt;
      status = VisitStatus.RESCHEDULE_PROPOSED;
    } else if (
      action === "complete" &&
      current.status === VisitStatus.APPROVED &&
      hoursLater(current.scheduledAt) <= now
    )
      status = VisitStatus.COMPLETED;
    else if (
      action === "approve-cancellation" &&
      current.status === VisitStatus.CANCELLATION_REQUESTED
    ) {
      proposedAt = null;
      status = VisitStatus.CANCELLED;
    } else if (
      action === "reject-cancellation" &&
      current.status === VisitStatus.CANCELLATION_REQUESTED
    ) {
      status = current.cancellationPreviousStatus ?? VisitStatus.APPROVED;
    } else
      throw new VisitError(
        409,
        "VISIT_STATE_CONFLICT",
        "This action is not valid for the visit's current status.",
      );
    const changed = await tx.propertyVisit.updateMany({
      where: { id, providerId: user.id, status: current.status },
      data: {
        status,
        scheduledAt,
        proposedAt,
        proposalPreviousStatus:
          status === VisitStatus.RESCHEDULE_PROPOSED
            ? current.status === VisitStatus.REQUESTED
              ? VisitStatus.REQUESTED
              : VisitStatus.APPROVED
            : null,
        cancellationPreviousStatus: null,
      },
    });
    if (!changed.count)
      throw new VisitError(409, "VISIT_STATE_CONFLICT", "This visit has already changed.");
    await recordEvent(tx, {
      visitId: id,
      actorId: user.id,
      fromStatus: current.status,
      toStatus: status,
      scheduledAt,
      proposedAt,
      message: input.message,
    });
    const title =
      current.status === VisitStatus.CANCELLATION_REQUESTED
        ? action === "approve-cancellation"
          ? "Visit cancellation approved"
          : "Visit cancellation declined"
        : status === VisitStatus.APPROVED
          ? "Property visit confirmed"
          : status === VisitStatus.REJECTED
            ? "Visit request declined"
            : status === VisitStatus.RESCHEDULE_PROPOSED
              ? "Alternative visit time proposed"
              : status === VisitStatus.CANCELLED
                ? "Visit cancelled"
                : status === VisitStatus.COMPLETED
                  ? "Visit marked completed"
                  : "Visit updated";
    await tx.notification.create({
      data: {
        userId: current.customerId,
        title,
        message:
          input.message ??
          `${current.inquiry.listing.title}: your visit is now ${status.toLowerCase().replaceAll("_", " ")}.`,
        notificationType: NotificationType.VISIT,
        relatedEntityType: "VISIT",
        relatedEntityId: id,
      },
    });
    return serializeVisit(
      await tx.propertyVisit.findUniqueOrThrow({ where: { id }, include: visitInclude }),
    );
  });
}

export async function customerVisitAction(
  user: BookingUser,
  id: string,
  action: "request-reschedule" | "request-cancellation" | "accept-proposal" | "reject-proposal",
  input: { proposedAt?: Date; message?: string } = {},
) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new VisitError(403, "FORBIDDEN", "A customer role is required.");
  const current = await getOwnedVisit(user, id);
  if (current.customerId !== user.id)
    throw new VisitError(404, "VISIT_NOT_FOUND", "Visit not found.");
  return prisma.$transaction(async (tx) => {
    let status: VisitStatus;
    let scheduledAt = current.scheduledAt;
    let proposedAt: Date | null = current.proposedAt;
    if (
      action === "request-reschedule" &&
      current.status === VisitStatus.APPROVED &&
      current.scheduledAt > new Date()
    ) {
      if (!input.proposedAt)
        throw new VisitError(
          400,
          "VALIDATION_ERROR",
          "A proposedAt date is required to request a reschedule.",
        );
      await checkListingSlot(current.inquiry.listing.id, input.proposedAt);
      await lockProviderSchedule(tx, current.providerId);
      await assertSlotAvailable(tx, current.providerId, input.proposedAt, id);
      proposedAt = input.proposedAt;
      status = VisitStatus.RESCHEDULE_REQUESTED;
    } else if (
      action === "request-cancellation" &&
      current.scheduledAt > new Date() &&
      (current.status === VisitStatus.APPROVED || current.status === VisitStatus.REQUESTED)
    )
      status = VisitStatus.CANCELLATION_REQUESTED;
    else if (
      action === "accept-proposal" &&
      current.status === VisitStatus.RESCHEDULE_PROPOSED &&
      current.proposedAt
    ) {
      await checkListingSlot(current.inquiry.listing.id, current.proposedAt);
      await lockProviderSchedule(tx, current.providerId);
      await assertSlotAvailable(tx, current.providerId, current.proposedAt, id);
      scheduledAt = current.proposedAt;
      proposedAt = null;
      status = VisitStatus.APPROVED;
    } else if (action === "reject-proposal" && current.status === VisitStatus.RESCHEDULE_PROPOSED) {
      status = current.proposalPreviousStatus ?? VisitStatus.APPROVED;
      proposedAt = null;
    } else
      throw new VisitError(
        409,
        "VISIT_STATE_CONFLICT",
        "This action is not valid for the visit's current status.",
      );
    const changed = await tx.propertyVisit.updateMany({
      where: { id, customerId: user.id, status: current.status },
      data: {
        status,
        scheduledAt,
        proposedAt,
        proposalPreviousStatus: null,
        cancellationPreviousStatus:
          status === VisitStatus.CANCELLATION_REQUESTED ? current.status : null,
      },
    });
    if (!changed.count)
      throw new VisitError(409, "VISIT_STATE_CONFLICT", "This visit has already changed.");
    await recordEvent(tx, {
      visitId: id,
      actorId: user.id,
      fromStatus: current.status,
      toStatus: status,
      scheduledAt,
      proposedAt,
      message: input.message,
    });
    const recipientId = current.providerId;
    await tx.notification.create({
      data: {
        userId: recipientId,
        title:
          status === VisitStatus.RESCHEDULE_REQUESTED
            ? "Visit reschedule requested"
            : status === VisitStatus.CANCELLATION_REQUESTED
              ? "Visit cancellation requested"
              : status === VisitStatus.CANCELLED
                ? "Visit request cancelled"
                : "Alternative time response",
        message:
          input.message ?? `A customer updated the visit for ${current.inquiry.listing.title}.`,
        notificationType: NotificationType.VISIT,
        relatedEntityType: "VISIT",
        relatedEntityId: id,
      },
    });
    return serializeVisit(
      await tx.propertyVisit.findUniqueOrThrow({ where: { id }, include: visitInclude }),
    );
  });
}
