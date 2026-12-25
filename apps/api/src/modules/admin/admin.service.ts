import {
  ListingStatus,
  ListingReportStatus,
  ModerationDecision,
  NotificationType,
  Prisma,
  ProviderVerificationStatus,
  ReviewModerationStatus,
  ReviewReportStatus,
  UserRole,
  type PrismaClient,
} from "@prisma/client";
import { prisma } from "../../core/db";
import { isUuid } from "../../core/uuid";
import { ListingServiceError } from "../../core/errors";
import { createMediaPresenter } from "../media/media.presenter";
import { r2Storage, type MediaStorage } from "../media/media.storage";
import { listingInclude } from "../listings/listings.serializers";
import {
  applyChange,
  deleteStoredFiles,
  discardChange,
  waitingForApproval,
} from "../listings/listings.changes";
import { recordAudit, type AuditAction } from "./admin.audit";
import { checkListing } from "./admin.listing-checks";
import type { AuditFilters, Audience, Page, UserUpdate } from "./admin.validation";

/**
 * Admin business rules. Callers (routes) have already verified that `adminId` is an active ADMIN.
 * Errors reuse ListingServiceError so every module answers with the same `{ success, error }` envelope.
 */

const userSummarySelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  profileImageUrl: true,
  isActive: true,
  createdAt: true,
  roles: { select: { role: true } },
  providerProfile: { select: { id: true, businessName: true, verificationStatus: true } },
} satisfies Prisma.UserSelect;

type UserSummaryRow = Prisma.UserGetPayload<{ select: typeof userSummarySelect }>;

function toUserSummary(user: UserSummaryRow) {
  return { ...user, roles: user.roles.map(({ role }) => role) };
}

function pagination(page: Page, total: number) {
  return {
    page: page.page,
    limit: page.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / page.limit)),
  };
}

function notFound(what: "USER" | "PROVIDER" | "LISTING"): never {
  const label = what === "USER" ? "User" : what === "PROVIDER" ? "Provider" : "Listing";
  throw new ListingServiceError(404, `${what}_NOT_FOUND`, `${label} not found.`);
}

const DECISION_STATUS: Record<ModerationDecision, ListingStatus> = {
  APPROVED: ListingStatus.PUBLISHED,
  REJECTED: ListingStatus.REJECTED,
  FLAGGED: ListingStatus.PENDING_REVIEW,
};

export function createAdminService(
  database: PrismaClient = prisma,
  storage: MediaStorage = r2Storage,
) {
  const { presentListing } = createMediaPresenter(storage);

  async function activeAdminCount(transaction: Prisma.TransactionClient) {
    return transaction.user.count({
      where: { isActive: true, roles: { some: { role: UserRole.ADMIN } } },
    });
  }

  async function findUserOr404(transaction: Prisma.TransactionClient, userId: string) {
    if (!isUuid(userId)) notFound("USER");
    const user = await transaction.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    if (!user) notFound("USER");
    return user;
  }

  return {
    async overview() {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [
        users,
        newUsers7d,
        inactiveUsers,
        admins,
        owners,
        tenants,
        providersPending,
        providersVerified,
        listingGroups,
        bookings,
        payments,
        openReports,
        flaggedReviews,
        recentDecisions,
        pendingChanges,
        listingReports,
      ] = await Promise.all([
        database.user.count(),
        database.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
        database.user.count({ where: { isActive: false } }),
        database.user.count({
          where: { isActive: true, roles: { some: { role: UserRole.ADMIN } } },
        }),
        database.user.count({ where: { roles: { some: { role: UserRole.PROVIDER } } } }),
        database.user.count({ where: { roles: { some: { role: UserRole.CUSTOMER } } } }),
        // Only submitted applications count: profiles auto-created by drafting a listing are not applications.
        database.providerProfile.count({
          where: {
            verificationStatus: ProviderVerificationStatus.PENDING,
            submittedAt: { not: null },
          },
        }),
        database.providerProfile.count({
          where: { verificationStatus: ProviderVerificationStatus.VERIFIED },
        }),
        database.listing.groupBy({ by: ["status"], _count: { _all: true } }),
        database.booking.count(),
        database.payment.count(),
        database.reviewReport.count({ where: { status: ReviewReportStatus.OPEN } }),
        database.review.count({
          where: { moderationStatus: ReviewModerationStatus.PENDING_REVIEW, deletedAt: null },
        }),
        database.moderationRecord.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          include: {
            listing: { select: { id: true, title: true } },
            admin: { select: { id: true, firstName: true, lastName: true } },
          },
        }),
        database.listing.count({ where: waitingForApproval }),
        database.listingReport.count({ where: { status: ListingReportStatus.OPEN } }),
      ]);
      const listings = Object.fromEntries(
        Object.values(ListingStatus).map((status) => [status, 0]),
      ) as Record<ListingStatus, number>;
      for (const group of listingGroups) listings[group.status] = group._count._all;
      return {
        users,
        newUsers7d,
        inactiveUsers,
        admins,
        owners,
        tenants,
        providersPending,
        providersVerified,
        listings,
        bookings,
        payments,
        openReports,
        flaggedReviews,
        recentDecisions,
        pendingChanges,
        listingReports,
      };
    },

    async listUsers(
      filters: { q?: string; role?: UserRole; status?: "active" | "inactive" } & Page,
    ) {
      const where: Prisma.UserWhereInput = {
        ...(filters.q
          ? {
              OR: [
                { email: { contains: filters.q, mode: "insensitive" } },
                { firstName: { contains: filters.q, mode: "insensitive" } },
                { lastName: { contains: filters.q, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(filters.role ? { roles: { some: { role: filters.role } } } : {}),
        ...(filters.status ? { isActive: filters.status === "active" } : {}),
      };
      const [total, users] = await Promise.all([
        database.user.count({ where }),
        database.user.findMany({
          where,
          select: userSummarySelect,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          skip: filters.skip,
          take: filters.limit,
        }),
      ]);
      return { data: users.map(toUserSummary), pagination: pagination(filters, total) };
    },

    async getUser(userId: string) {
      if (!isUuid(userId)) notFound("USER");
      const user = await database.user.findUnique({
        where: { id: userId },
        select: {
          ...userSummarySelect,
          clerkUserId: true,
          updatedAt: true,
          providerProfile: {
            select: {
              id: true,
              businessName: true,
              verificationStatus: true,
              verificationNotes: true,
              verifiedAt: true,
              createdAt: true,
              listings: {
                select: {
                  id: true,
                  title: true,
                  status: true,
                  listingType: true,
                  city: true,
                  area: true,
                  updatedAt: true,
                },
                orderBy: { updatedAt: "desc" },
                take: 50,
              },
            },
          },
          notifications: {
            select: {
              id: true,
              title: true,
              message: true,
              notificationType: true,
              isRead: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: 20,
          },
          _count: {
            select: {
              favorites: true,
              notifications: true,
              bookings: true,
              reviews: true,
              moderationRecords: true,
            },
          },
        },
      });
      if (!user) notFound("USER");
      return { ...user, roles: user.roles.map(({ role }) => role) };
    },

    async updateUser(adminId: string, userId: string, update: UserUpdate) {
      const updated = await database.$transaction(async (transaction) => {
        const user = await findUserOr404(transaction, userId);
        if (update.isActive === false && user.id === adminId) {
          throw new ListingServiceError(
            409,
            "CANNOT_DEACTIVATE_SELF",
            "You cannot deactivate your own account.",
          );
        }
        if (
          update.isActive === false &&
          user.isActive &&
          user.roles.some(({ role }) => role === UserRole.ADMIN) &&
          (await activeAdminCount(transaction)) <= 1
        ) {
          throw new ListingServiceError(
            409,
            "LAST_ADMIN",
            "The last active admin cannot be deactivated.",
          );
        }
        const wasActive = user.isActive;
        const changes: Record<
          string,
          { from: string | boolean | null; to: string | boolean | null }
        > = {};
        for (const [field, to] of Object.entries(update) as Array<
          [keyof UserUpdate, string | boolean | null]
        >) {
          const from = user[field] ?? null;
          if (from !== to) changes[field] = { from, to };
        }
        const saved = await transaction.user.update({
          where: { id: user.id },
          data: update,
          select: userSummarySelect,
        });
        const action: AuditAction =
          update.isActive !== undefined && update.isActive !== wasActive
            ? update.isActive
              ? "USER_ACTIVATED"
              : "USER_DEACTIVATED"
            : "USER_UPDATED";
        await recordAudit(transaction, {
          adminId,
          action,
          targetType: "USER",
          targetId: user.id,
          summary: `${action === "USER_UPDATED" ? "Updated" : action === "USER_ACTIVATED" ? "Reactivated" : "Deactivated"} user ${user.email}`,
          metadata: changes,
        });
        if (update.isActive !== undefined && update.isActive !== wasActive) {
          await transaction.notification.create({
            data: {
              userId: user.id,
              notificationType: NotificationType.SYSTEM,
              title: update.isActive
                ? "Your account was reactivated"
                : "Your account was deactivated",
              message: update.isActive
                ? "An administrator reactivated your Rent & Nest account."
                : "An administrator deactivated your Rent & Nest account. Contact support if you think this is a mistake.",
              relatedEntityType: "USER",
              relatedEntityId: user.id,
            },
          });
        }
        return saved;
      });
      return toUserSummary(updated);
    },

    async setRoles(adminId: string, userId: string, roles: UserRole[]) {
      const updated = await database.$transaction(async (transaction) => {
        const user = await findUserOr404(transaction, userId);
        const current = new Set(user.roles.map(({ role }) => role));
        const next = new Set(roles);
        const losingAdmin = current.has(UserRole.ADMIN) && !next.has(UserRole.ADMIN);
        if (losingAdmin && user.id === adminId)
          throw new ListingServiceError(
            409,
            "CANNOT_REMOVE_OWN_ADMIN",
            "You cannot remove your own admin role.",
          );
        if (losingAdmin && user.isActive && (await activeAdminCount(transaction)) <= 1)
          throw new ListingServiceError(
            409,
            "LAST_ADMIN",
            "The last active admin cannot lose the admin role.",
          );

        const added = [...next].filter((role) => !current.has(role));
        const removed = [...current].filter((role) => !next.has(role));
        if (removed.length)
          await transaction.userRoleAssignment.deleteMany({
            where: { userId: user.id, role: { in: removed } },
          });
        if (added.length)
          await transaction.userRoleAssignment.createMany({
            data: added.map((role) => ({ userId: user.id, role })),
            skipDuplicates: true,
          });
        if (added.length || removed.length) {
          const parts = [
            added.length ? `added ${added.join(", ")}` : "",
            removed.length ? `removed ${removed.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join("; ");
          await transaction.notification.create({
            data: {
              userId: user.id,
              notificationType: NotificationType.SYSTEM,
              title: "Your account roles changed",
              message: `An administrator updated your roles: ${parts}.`,
              relatedEntityType: "USER",
              relatedEntityId: user.id,
            },
          });
        }
        await recordAudit(transaction, {
          adminId,
          action: "USER_ROLES_CHANGED",
          targetType: "USER",
          targetId: user.id,
          summary: `Changed roles of ${user.email}`,
          metadata: { added, removed },
        });
        return transaction.user.findUniqueOrThrow({
          where: { id: user.id },
          select: userSummarySelect,
        });
      });
      return toUserSummary(updated);
    },

    async listProviders(filters: { status?: ProviderVerificationStatus } & Page) {
      // The default queue is real applications only: PENDING profiles with a submission date.
      const where: Prisma.ProviderProfileWhereInput = {
        ...(filters.status ? { verificationStatus: filters.status } : {}),
        ...(filters.status === ProviderVerificationStatus.PENDING
          ? { submittedAt: { not: null } }
          : {}),
      };
      const [total, providers] = await Promise.all([
        database.providerProfile.count({ where }),
        database.providerProfile.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phone: true,
                isActive: true,
              },
            },
            _count: { select: { listings: true } },
          },
          orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
          skip: filters.skip,
          take: filters.limit,
        }),
      ]);
      return {
        data: providers.map(({ verificationDocumentKey: _key, ...provider }) => provider),
        pagination: pagination(filters, total),
      };
    },

    async decideProvider(
      adminId: string,
      providerId: string,
      decision: { status: ProviderVerificationStatus; notes: string | null },
    ) {
      if (!isUuid(providerId)) notFound("PROVIDER");
      const result = await database.$transaction(async (transaction) => {
        const provider = await transaction.providerProfile.findUnique({
          where: { id: providerId },
        });
        if (!provider) notFound("PROVIDER");
        const verified = decision.status === ProviderVerificationStatus.VERIFIED;
        const saved = await transaction.providerProfile.update({
          where: { id: provider.id },
          data: {
            verificationStatus: decision.status,
            verificationNotes: decision.notes,
            verifiedAt: verified ? new Date() : null,
            // Losing host approval also takes away the badge.
            ...(verified ? {} : { idCheckedAt: null }),
            reviewedAt: new Date(),
          },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phone: true,
                isActive: true,
              },
            },
            _count: { select: { listings: true } },
          },
        });
        // Provider endpoints need both a VERIFIED profile and the PROVIDER role.
        if (verified)
          await transaction.userRoleAssignment.createMany({
            data: [{ userId: provider.userId, role: UserRole.PROVIDER }],
            skipDuplicates: true,
          });
        const title = verified
          ? "You are now a verified provider"
          : decision.status === ProviderVerificationStatus.REJECTED
            ? "Provider verification was not approved"
            : "Provider verification is pending again";
        await transaction.notification.create({
          data: {
            userId: provider.userId,
            notificationType: NotificationType.SYSTEM,
            title,
            message: decision.notes
              ? `${title}. Note from the admin: ${decision.notes}`
              : `${title}.`,
            relatedEntityType: "PROVIDER_PROFILE",
            relatedEntityId: provider.id,
          },
        });
        const action: AuditAction = verified
          ? "HOST_APPROVED"
          : decision.status === ProviderVerificationStatus.REJECTED
            ? "HOST_REJECTED"
            : "HOST_RESET_PENDING";
        await recordAudit(transaction, {
          adminId,
          action,
          targetType: "PROVIDER_PROFILE",
          targetId: provider.id,
          summary: `${verified ? "Approved" : decision.status === ProviderVerificationStatus.REJECTED ? "Rejected" : "Reset to pending"} host application of ${saved.user.email}`,
          metadata: {
            status: { from: provider.verificationStatus, to: decision.status },
            ...(decision.notes ? { notes: decision.notes } : {}),
          },
        });
        const { verificationDocumentKey: _key, ...safe } = saved;
        return safe;
      });
      return result;
    },

    async listListings(
      filters: {
        status?: ListingStatus;
        type?: Prisma.ListingWhereInput["listingType"];
        q?: string;
        changes?: boolean;
      } & Page,
    ) {
      const where: Prisma.ListingWhereInput = {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.type ? { listingType: filters.type } : {}),
        ...(filters.changes ? { AND: [waitingForApproval] } : {}),
        ...(filters.q
          ? {
              OR: [
                { title: { contains: filters.q, mode: "insensitive" } },
                { city: { contains: filters.q, mode: "insensitive" } },
                { area: { contains: filters.q, mode: "insensitive" } },
              ],
            }
          : {}),
      };
      const [total, listings] = await Promise.all([
        database.listing.count({ where }),
        database.listing.findMany({
          where,
          select: {
            id: true,
            title: true,
            listingType: true,
            propertyType: true,
            status: true,
            city: true,
            area: true,
            price: true,
            currency: true,
            createdAt: true,
            updatedAt: true,
            description: true,
            latitude: true,
            longitude: true,
            provider: {
              select: {
                id: true,
                businessName: true,
                verificationStatus: true,
                user: { select: { id: true, firstName: true, lastName: true, email: true } },
              },
            },
            _count: { select: { media: true } },
          },
          orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
          skip: filters.skip,
          take: filters.limit,
        }),
      ]);
      return {
        // The description and exact point are only needed for the check, so they are not sent back.
        data: listings.map(({ description, latitude, longitude, ...listing }) => ({
          ...listing,
          price: Number(listing.price.toString()),
          check: checkListing({
            title: listing.title,
            description: description ?? "",
            photos: listing._count?.media ?? 0,
            hasMapPoint: latitude != null && longitude != null,
          }),
        })),
        pagination: pagination(filters, total),
      };
    },

    async getListing(listingId: string) {
      if (!isUuid(listingId)) notFound("LISTING");
      const listing = await database.listing.findUnique({
        where: { id: listingId },
        include: listingInclude,
      });
      if (!listing) notFound("LISTING");
      const [provider, history] = await Promise.all([
        database.providerProfile.findUnique({
          where: { id: listing.providerId },
          select: {
            id: true,
            businessName: true,
            verificationStatus: true,
            user: {
              select: { id: true, firstName: true, lastName: true, email: true, phone: true },
            },
          },
        }),
        database.moderationRecord.findMany({
          where: { listingId },
          orderBy: { createdAt: "desc" },
          include: { admin: { select: { id: true, firstName: true, lastName: true } } },
        }),
      ]);
      return { listing: await presentListing(listing, true), provider, history };
    },

    async decideListing(
      adminId: string,
      listingId: string,
      decision: { decision: ModerationDecision; reason: string | null },
    ) {
      if (!isUuid(listingId)) notFound("LISTING");
      const result = await database.$transaction(async (transaction) => {
        const listing = await transaction.listing.findUnique({
          where: { id: listingId },
          include: { provider: { select: { userId: true } } },
        });
        if (!listing) notFound("LISTING");
        const status = DECISION_STATUS[decision.decision];
        const now = new Date();
        await transaction.listing.update({
          where: { id: listing.id },
          data: {
            status,
            ...(status === ListingStatus.PUBLISHED
              ? {
                  publishedAt: listing.publishedAt ?? now,
                  archivedAt: null,
                  // The month before the owner is asked again starts when the home goes live.
                  availabilityConfirmedAt: now,
                  availabilityAskedAt: null,
                }
              : {}),
          },
        });
        const record = await transaction.moderationRecord.create({
          data: {
            listingId: listing.id,
            adminId,
            decision: decision.decision,
            reason: decision.reason,
          },
        });
        const title =
          decision.decision === ModerationDecision.APPROVED
            ? `"${listing.title}" is now live`
            : decision.decision === ModerationDecision.REJECTED
              ? `"${listing.title}" was not approved`
              : `"${listing.title}" needs another review`;
        await transaction.notification.create({
          data: {
            userId: listing.provider.userId,
            notificationType: NotificationType.LISTING,
            title: title.slice(0, 191),
            message: decision.reason
              ? `Reason from the admin: ${decision.reason}`
              : "An administrator approved your listing. It now appears in search and on the map.",
            relatedEntityType: "LISTING",
            relatedEntityId: listing.id,
          },
        });
        const action: AuditAction =
          decision.decision === ModerationDecision.APPROVED
            ? "LISTING_APPROVED"
            : decision.decision === ModerationDecision.REJECTED
              ? "LISTING_REJECTED"
              : "LISTING_FLAGGED";
        await recordAudit(transaction, {
          adminId,
          action,
          targetType: "LISTING",
          targetId: listing.id,
          summary: `${decision.decision === ModerationDecision.APPROVED ? "Approved" : decision.decision === ModerationDecision.REJECTED ? "Rejected" : "Flagged"} listing "${listing.title}"`,
          metadata: {
            status: { from: listing.status, to: status },
            ...(decision.reason ? { reason: decision.reason } : {}),
          },
        });
        return { listingId: listing.id, status, record };
      });
      return result;
    },

    /** The public "Verified" badge comes from this tick and nothing else. */
    async setIdChecked(adminId: string, providerId: string, checked: boolean) {
      if (!isUuid(providerId)) notFound("PROVIDER");
      return database.$transaction(async (transaction) => {
        const provider = await transaction.providerProfile.findUnique({
          where: { id: providerId },
          include: { user: { select: { email: true } } },
        });
        if (!provider) notFound("PROVIDER");
        if (checked && provider.verificationStatus !== ProviderVerificationStatus.VERIFIED)
          throw new ListingServiceError(
            409,
            "HOST_NOT_APPROVED",
            "Approve this host before marking their ID as checked.",
          );
        const idCheckedAt = checked ? new Date() : null;
        await transaction.providerProfile.update({
          where: { id: providerId },
          data: { idCheckedAt },
        });
        await recordAudit(transaction, {
          adminId,
          action: checked ? "HOST_ID_CHECKED" : "HOST_ID_UNCHECKED",
          targetType: "PROVIDER_PROFILE",
          targetId: providerId,
          summary: `${checked ? "Marked" : "Unmarked"} the ID of ${provider.user.email} as checked`,
        });
        return { id: providerId, idCheckedAt };
      });
    },

    /** Approves or turns down the price, address and photos an owner changed on a live home. */
    async decideChange(
      adminId: string,
      listingId: string,
      decision: { approve: boolean; reason: string | null },
    ) {
      if (!isUuid(listingId)) notFound("LISTING");
      const files = await database.$transaction(async (transaction) => {
        const listing = await transaction.listing.findFirst({
          where: { id: listingId, ...waitingForApproval },
          include: { provider: { select: { userId: true } } },
        });
        if (!listing)
          throw new ListingServiceError(
            404,
            "CHANGE_NOT_FOUND",
            "This listing has no change waiting for approval.",
          );
        const unused = decision.approve
          ? await applyChange(transaction, listingId)
          : await discardChange(transaction, listingId);
        const outcome = decision.approve ? "approved" : "not approved";
        await transaction.notification.create({
          data: {
            userId: listing.provider.userId,
            notificationType: NotificationType.LISTING,
            title: `Your change to "${listing.title}" was ${outcome}`.slice(0, 191),
            message: decision.reason
              ? `Reason from the admin: ${decision.reason}`
              : "The new details are now public.",
            relatedEntityType: "LISTING",
            relatedEntityId: listingId,
          },
        });
        await recordAudit(transaction, {
          adminId,
          action: decision.approve ? "LISTING_CHANGE_APPROVED" : "LISTING_CHANGE_REJECTED",
          targetType: "LISTING",
          targetId: listingId,
          summary: `Change to listing "${listing.title}" ${outcome}`,
          ...(decision.reason ? { metadata: { reason: decision.reason } } : {}),
        });
        return unused;
      });
      await deleteStoredFiles(storage, files);
      return { listingId, approved: decision.approve };
    },

    async sendNotification(
      adminId: string,
      input: { title: string; message: string; audience?: Audience; userIds?: string[] },
    ) {
      const roleFor: Record<Exclude<Audience, "ALL">, UserRole> = {
        CUSTOMERS: UserRole.CUSTOMER,
        PROVIDERS: UserRole.PROVIDER,
        ADMINS: UserRole.ADMIN,
      };
      const where: Prisma.UserWhereInput = input.userIds
        ? { id: { in: input.userIds }, isActive: true }
        : {
            isActive: true,
            ...(input.audience && input.audience !== "ALL"
              ? { roles: { some: { role: roleFor[input.audience] } } }
              : {}),
          };
      return database.$transaction(async (transaction) => {
        const recipients = await transaction.user.findMany({ where, select: { id: true } });
        if (!recipients.length)
          throw new ListingServiceError(
            422,
            "NO_RECIPIENTS",
            "No active users match these recipients.",
          );
        const { count } = await transaction.notification.createMany({
          data: recipients.map(({ id }) => ({
            userId: id,
            title: input.title,
            message: input.message,
            notificationType: NotificationType.SYSTEM,
          })),
        });
        await recordAudit(transaction, {
          adminId,
          action: "NOTIFICATION_SENT",
          targetType: "NOTIFICATION",
          summary: `Sent "${input.title}" to ${count} user(s)`,
          metadata: {
            title: input.title,
            recipients: count,
            ...(input.audience ? { audience: input.audience } : {}),
          },
        });
        return { sent: count };
      });
    },

    /** One host application with a short-lived signed link to the private ID/photo (admins only). */
    async getProvider(providerId: string) {
      if (!isUuid(providerId)) notFound("PROVIDER");
      const provider = await database.providerProfile.findUnique({
        where: { id: providerId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              isActive: true,
            },
          },
          _count: { select: { listings: true } },
        },
      });
      if (!provider) notFound("PROVIDER");
      const { verificationDocumentKey, ...safe } = provider;
      let documentUrl: string | null = null;
      if (verificationDocumentKey && storage.isConfigured()) {
        try {
          documentUrl = await storage.createPresignedDownloadUrl(verificationDocumentKey, 300);
        } catch {
          documentUrl = null;
        }
      }
      return { ...safe, hasDocument: Boolean(verificationDocumentKey), documentUrl };
    },

    async listAudit(filters: AuditFilters) {
      const where: Prisma.AdminAuditLogWhereInput = {
        ...(filters.adminId ? { adminId: filters.adminId } : {}),
        ...(filters.action ? { action: filters.action } : {}),
        ...(filters.targetType ? { targetType: filters.targetType } : {}),
        ...(filters.from || filters.to
          ? {
              createdAt: {
                ...(filters.from ? { gte: filters.from } : {}),
                ...(filters.to ? { lte: filters.to } : {}),
              },
            }
          : {}),
      };
      const [total, entries] = await Promise.all([
        database.adminAuditLog.count({ where }),
        database.adminAuditLog.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          skip: filters.skip,
          take: filters.limit,
          include: {
            admin: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        }),
      ]);
      return { data: entries, pagination: pagination(filters, total) };
    },

    async moderationHistory(page: Page) {
      const [total, records] = await Promise.all([
        database.moderationRecord.count(),
        database.moderationRecord.findMany({
          orderBy: { createdAt: "desc" },
          skip: page.skip,
          take: page.limit,
          include: {
            listing: { select: { id: true, title: true, status: true } },
            admin: { select: { id: true, firstName: true, lastName: true } },
          },
        }),
      ]);
      return { data: records, pagination: pagination(page, total) };
    },
  };
}
