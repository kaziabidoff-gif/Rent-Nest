import { ListingStatus, ModerationDecision, NotificationType, Prisma, ProviderVerificationStatus, UserRole, type PrismaClient } from "@prisma/client";
import { prisma } from "../db";
import { isUuid } from "../lib/uuid";
import { ListingServiceError } from "../listings/errors";
import { createMediaPresenter } from "../listings/media-presenter";
import { r2Storage, type MediaStorage } from "../listings/r2-storage";
import { listingInclude } from "../listings/serializers";
import type { Audience, Page, UserUpdate } from "./validation";

/**
 * Admin business rules. Callers (routes) have already verified that `adminId` is an active ADMIN.
 * Errors reuse ListingServiceError so every module answers with the same `{ success, error }` envelope.
 */

const userSummarySelect = {
  id: true, email: true, firstName: true, lastName: true, phone: true, profileImageUrl: true, isActive: true, createdAt: true,
  roles: { select: { role: true } },
  providerProfile: { select: { id: true, businessName: true, verificationStatus: true } },
} satisfies Prisma.UserSelect;

type UserSummaryRow = Prisma.UserGetPayload<{ select: typeof userSummarySelect }>;

function toUserSummary(user: UserSummaryRow) {
  return { ...user, roles: user.roles.map(({ role }) => role) };
}

function pagination(page: Page, total: number) {
  return { page: page.page, limit: page.limit, total, totalPages: Math.max(1, Math.ceil(total / page.limit)) };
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

export function createAdminService(database: PrismaClient = prisma, storage: MediaStorage = r2Storage) {
  const { presentListing } = createMediaPresenter(storage);

  async function activeAdminCount(transaction: Prisma.TransactionClient) {
    return transaction.user.count({ where: { isActive: true, roles: { some: { role: UserRole.ADMIN } } } });
  }

  async function findUserOr404(transaction: Prisma.TransactionClient, userId: string) {
    if (!isUuid(userId)) notFound("USER");
    const user = await transaction.user.findUnique({ where: { id: userId }, include: { roles: true } });
    if (!user) notFound("USER");
    return user;
  }

  return {
    async overview() {
      const [users, inactiveUsers, admins, providersPending, providersVerified, listingGroups, recentDecisions] = await Promise.all([
        database.user.count(),
        database.user.count({ where: { isActive: false } }),
        database.user.count({ where: { isActive: true, roles: { some: { role: UserRole.ADMIN } } } }),
        database.providerProfile.count({ where: { verificationStatus: ProviderVerificationStatus.PENDING } }),
        database.providerProfile.count({ where: { verificationStatus: ProviderVerificationStatus.VERIFIED } }),
        database.listing.groupBy({ by: ["status"], _count: { _all: true } }),
        database.moderationRecord.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          include: { listing: { select: { id: true, title: true } }, admin: { select: { id: true, firstName: true, lastName: true } } },
        }),
      ]);
      const listings = Object.fromEntries(Object.values(ListingStatus).map((status) => [status, 0])) as Record<ListingStatus, number>;
      for (const group of listingGroups) listings[group.status] = group._count._all;
      return { users, inactiveUsers, admins, providersPending, providersVerified, listings, recentDecisions };
    },

    async listUsers(filters: { q?: string; role?: UserRole; status?: "active" | "inactive" } & Page) {
      const where: Prisma.UserWhereInput = {
        ...(filters.q ? { OR: [
          { email: { contains: filters.q, mode: "insensitive" } },
          { firstName: { contains: filters.q, mode: "insensitive" } },
          { lastName: { contains: filters.q, mode: "insensitive" } },
        ] } : {}),
        ...(filters.role ? { roles: { some: { role: filters.role } } } : {}),
        ...(filters.status ? { isActive: filters.status === "active" } : {}),
      };
      const [total, users] = await Promise.all([
        database.user.count({ where }),
        database.user.findMany({ where, select: userSummarySelect, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: filters.skip, take: filters.limit }),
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
              id: true, businessName: true, verificationStatus: true, verificationNotes: true, verifiedAt: true, createdAt: true,
              listings: { select: { id: true, title: true, status: true, listingType: true, city: true, area: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 50 },
            },
          },
          notifications: { select: { id: true, title: true, message: true, notificationType: true, isRead: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
          _count: { select: { favorites: true, notifications: true, bookings: true, reviews: true, moderationRecords: true } },
        },
      });
      if (!user) notFound("USER");
      return { ...user, roles: user.roles.map(({ role }) => role) };
    },

    async updateUser(adminId: string, userId: string, update: UserUpdate) {
      const updated = await database.$transaction(async (transaction) => {
        const user = await findUserOr404(transaction, userId);
        if (update.isActive === false && user.id === adminId) {
          throw new ListingServiceError(409, "CANNOT_DEACTIVATE_SELF", "You cannot deactivate your own account.");
        }
        if (update.isActive === false && user.isActive && user.roles.some(({ role }) => role === UserRole.ADMIN) && (await activeAdminCount(transaction)) <= 1) {
          throw new ListingServiceError(409, "LAST_ADMIN", "The last active admin cannot be deactivated.");
        }
        const wasActive = user.isActive;
        const saved = await transaction.user.update({ where: { id: user.id }, data: update, select: userSummarySelect });
        if (update.isActive !== undefined && update.isActive !== wasActive) {
          await transaction.notification.create({
            data: {
              userId: user.id,
              notificationType: NotificationType.SYSTEM,
              title: update.isActive ? "Your account was reactivated" : "Your account was deactivated",
              message: update.isActive ? "An administrator reactivated your Rent & Nest account." : "An administrator deactivated your Rent & Nest account. Contact support if you think this is a mistake.",
              relatedEntityType: "USER",
              relatedEntityId: user.id,
            },
          });
        }
        return saved;
      });
      console.info(`[ADMIN] ${adminId} updated user ${userId}: ${Object.keys(update).join(", ")}`);
      return toUserSummary(updated);
    },

    async setRoles(adminId: string, userId: string, roles: UserRole[]) {
      const updated = await database.$transaction(async (transaction) => {
        const user = await findUserOr404(transaction, userId);
        const current = new Set(user.roles.map(({ role }) => role));
        const next = new Set(roles);
        const losingAdmin = current.has(UserRole.ADMIN) && !next.has(UserRole.ADMIN);
        if (losingAdmin && user.id === adminId) throw new ListingServiceError(409, "CANNOT_REMOVE_OWN_ADMIN", "You cannot remove your own admin role.");
        if (losingAdmin && user.isActive && (await activeAdminCount(transaction)) <= 1) throw new ListingServiceError(409, "LAST_ADMIN", "The last active admin cannot lose the admin role.");

        const added = [...next].filter((role) => !current.has(role));
        const removed = [...current].filter((role) => !next.has(role));
        if (removed.length) await transaction.userRoleAssignment.deleteMany({ where: { userId: user.id, role: { in: removed } } });
        if (added.length) await transaction.userRoleAssignment.createMany({ data: added.map((role) => ({ userId: user.id, role })), skipDuplicates: true });
        if (added.length || removed.length) {
          const parts = [added.length ? `added ${added.join(", ")}` : "", removed.length ? `removed ${removed.join(", ")}` : ""].filter(Boolean).join("; ");
          await transaction.notification.create({
            data: { userId: user.id, notificationType: NotificationType.SYSTEM, title: "Your account roles changed", message: `An administrator updated your roles: ${parts}.`, relatedEntityType: "USER", relatedEntityId: user.id },
          });
        }
        return transaction.user.findUniqueOrThrow({ where: { id: user.id }, select: userSummarySelect });
      });
      console.info(`[ADMIN] ${adminId} set roles of user ${userId} to ${roles.join(", ")}`);
      return toUserSummary(updated);
    },

    async listProviders(filters: { status?: ProviderVerificationStatus } & Page) {
      const where: Prisma.ProviderProfileWhereInput = filters.status ? { verificationStatus: filters.status } : {};
      const [total, providers] = await Promise.all([
        database.providerProfile.count({ where }),
        database.providerProfile.findMany({
          where,
          include: { user: { select: { id: true, email: true, firstName: true, lastName: true, phone: true, isActive: true } }, _count: { select: { listings: true } } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          skip: filters.skip,
          take: filters.limit,
        }),
      ]);
      return { data: providers.map(({ verificationDocumentKey: _key, ...provider }) => provider), pagination: pagination(filters, total) };
    },

    async decideProvider(adminId: string, providerId: string, decision: { status: ProviderVerificationStatus; notes: string | null }) {
      if (!isUuid(providerId)) notFound("PROVIDER");
      const result = await database.$transaction(async (transaction) => {
        const provider = await transaction.providerProfile.findUnique({ where: { id: providerId } });
        if (!provider) notFound("PROVIDER");
        const verified = decision.status === ProviderVerificationStatus.VERIFIED;
        const saved = await transaction.providerProfile.update({
          where: { id: provider.id },
          data: { verificationStatus: decision.status, verificationNotes: decision.notes, verifiedAt: verified ? new Date() : null },
          include: { user: { select: { id: true, email: true, firstName: true, lastName: true, phone: true, isActive: true } }, _count: { select: { listings: true } } },
        });
        // Provider endpoints need both a VERIFIED profile and the PROVIDER role.
        if (verified) await transaction.userRoleAssignment.createMany({ data: [{ userId: provider.userId, role: UserRole.PROVIDER }], skipDuplicates: true });
        const title = verified ? "You are now a verified provider" : decision.status === ProviderVerificationStatus.REJECTED ? "Provider verification was not approved" : "Provider verification is pending again";
        await transaction.notification.create({
          data: {
            userId: provider.userId,
            notificationType: NotificationType.SYSTEM,
            title,
            message: decision.notes ? `${title}. Note from the admin: ${decision.notes}` : `${title}.`,
            relatedEntityType: "PROVIDER_PROFILE",
            relatedEntityId: provider.id,
          },
        });
        const { verificationDocumentKey: _key, ...safe } = saved;
        return safe;
      });
      console.info(`[ADMIN] ${adminId} set provider ${providerId} to ${decision.status}`);
      return result;
    },

    async listListings(filters: { status?: ListingStatus; type?: Prisma.ListingWhereInput["listingType"]; q?: string } & Page) {
      const where: Prisma.ListingWhereInput = {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.type ? { listingType: filters.type } : {}),
        ...(filters.q ? { OR: [
          { title: { contains: filters.q, mode: "insensitive" } },
          { city: { contains: filters.q, mode: "insensitive" } },
          { area: { contains: filters.q, mode: "insensitive" } },
        ] } : {}),
      };
      const [total, listings] = await Promise.all([
        database.listing.count({ where }),
        database.listing.findMany({
          where,
          select: {
            id: true, title: true, listingType: true, propertyType: true, status: true, city: true, area: true, price: true, currency: true, createdAt: true, updatedAt: true,
            provider: { select: { id: true, businessName: true, verificationStatus: true, user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
            _count: { select: { media: true } },
          },
          orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
          skip: filters.skip,
          take: filters.limit,
        }),
      ]);
      return { data: listings.map((listing) => ({ ...listing, price: Number(listing.price.toString()) })), pagination: pagination(filters, total) };
    },

    async getListing(listingId: string) {
      if (!isUuid(listingId)) notFound("LISTING");
      const listing = await database.listing.findUnique({ where: { id: listingId }, include: listingInclude });
      if (!listing) notFound("LISTING");
      const [provider, history] = await Promise.all([
        database.providerProfile.findUnique({
          where: { id: listing.providerId },
          select: { id: true, businessName: true, verificationStatus: true, user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } },
        }),
        database.moderationRecord.findMany({
          where: { listingId },
          orderBy: { createdAt: "desc" },
          include: { admin: { select: { id: true, firstName: true, lastName: true } } },
        }),
      ]);
      return { listing: await presentListing(listing, true), provider, history };
    },

    async decideListing(adminId: string, listingId: string, decision: { decision: ModerationDecision; reason: string | null }) {
      if (!isUuid(listingId)) notFound("LISTING");
      const result = await database.$transaction(async (transaction) => {
        const listing = await transaction.listing.findUnique({ where: { id: listingId }, include: { provider: { select: { userId: true } } } });
        if (!listing) notFound("LISTING");
        const status = DECISION_STATUS[decision.decision];
        const now = new Date();
        await transaction.listing.update({
          where: { id: listing.id },
          data: {
            status,
            ...(status === ListingStatus.PUBLISHED ? { publishedAt: listing.publishedAt ?? now, archivedAt: null } : {}),
          },
        });
        const record = await transaction.moderationRecord.create({ data: { listingId: listing.id, adminId, decision: decision.decision, reason: decision.reason } });
        const title = decision.decision === ModerationDecision.APPROVED
          ? `"${listing.title}" is now live`
          : decision.decision === ModerationDecision.REJECTED ? `"${listing.title}" was not approved` : `"${listing.title}" needs another review`;
        await transaction.notification.create({
          data: {
            userId: listing.provider.userId,
            notificationType: NotificationType.LISTING,
            title: title.slice(0, 191),
            message: decision.reason ? `Reason from the admin: ${decision.reason}` : "An administrator approved your listing. It now appears in search and on the map.",
            relatedEntityType: "LISTING",
            relatedEntityId: listing.id,
          },
        });
        return { listingId: listing.id, status, record };
      });
      console.info(`[ADMIN] ${adminId} ${decision.decision} listing ${listingId}`);
      return result;
    },

    async sendNotification(adminId: string, input: { title: string; message: string; audience?: Audience; userIds?: string[] }) {
      const roleFor: Record<Exclude<Audience, "ALL">, UserRole> = { CUSTOMERS: UserRole.CUSTOMER, PROVIDERS: UserRole.PROVIDER, ADMINS: UserRole.ADMIN };
      const where: Prisma.UserWhereInput = input.userIds
        ? { id: { in: input.userIds }, isActive: true }
        : { isActive: true, ...(input.audience && input.audience !== "ALL" ? { roles: { some: { role: roleFor[input.audience] } } } : {}) };
      const recipients = await database.user.findMany({ where, select: { id: true } });
      if (!recipients.length) throw new ListingServiceError(422, "NO_RECIPIENTS", "No active users match these recipients.");
      const { count } = await database.notification.createMany({
        data: recipients.map(({ id }) => ({ userId: id, title: input.title, message: input.message, notificationType: NotificationType.SYSTEM })),
      });
      console.info(`[ADMIN] ${adminId} sent a notification to ${count} user(s)`);
      return { sent: count };
    },

    async moderationHistory(page: Page) {
      const [total, records] = await Promise.all([
        database.moderationRecord.count(),
        database.moderationRecord.findMany({
          orderBy: { createdAt: "desc" },
          skip: page.skip,
          take: page.limit,
          include: { listing: { select: { id: true, title: true, status: true } }, admin: { select: { id: true, firstName: true, lastName: true } } },
        }),
      ]);
      return { data: records, pagination: pagination(page, total) };
    },
  };
}
