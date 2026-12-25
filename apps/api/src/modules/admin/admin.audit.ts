import type { Prisma } from "@prisma/client";

/** Every admin write records exactly one of these actions (spec 11 §9.2). */
export const AUDIT_ACTIONS = [
  "USER_UPDATED",
  "USER_ROLES_CHANGED",
  "USER_ACTIVATED",
  "USER_DEACTIVATED",
  "HOST_APPROVED",
  "HOST_REJECTED",
  "HOST_RESET_PENDING",
  "LISTING_APPROVED",
  "LISTING_REJECTED",
  "LISTING_FLAGGED",
  "NOTIFICATION_SENT",
  "REVIEW_APPROVED",
  "REVIEW_REJECTED",
  "REPORT_RESOLVED",
  "REPORT_DISMISSED",
  "AMENITY_CREATED",
  "AMENITY_DELETED",
  "CONVERSATION_VIEWED",
  "CONVERSATION_REPORT_CLOSED",
  "REFUND_MARKED",
  "HOST_ID_CHECKED",
  "HOST_ID_UNCHECKED",
  "LISTING_CHANGE_APPROVED",
  "LISTING_CHANGE_REJECTED",
  "LISTING_HIDDEN",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export const AUDIT_TARGET_TYPES = [
  "USER",
  "PROVIDER_PROFILE",
  "LISTING",
  "NOTIFICATION",
  "REVIEW",
  "REVIEW_REPORT",
  "AMENITY",
  "CONVERSATION",
  "REFUND",
  "LISTING_REPORT",
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

export type AuditEntry = {
  adminId: string;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId?: string | null;
  summary: string;
  /** Before/after of changed fields only. Never secrets, tokens or document keys. */
  metadata?: Prisma.InputJsonValue;
};

/**
 * Writes one audit row using the caller's transaction client, so the row commits or rolls back together
 * with the action itself. This is the only writer; the API exposes no edit or delete for this table.
 */
export async function recordAudit(transaction: Prisma.TransactionClient, entry: AuditEntry) {
  await transaction.adminAuditLog.create({
    data: {
      adminId: entry.adminId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      summary: entry.summary.slice(0, 500),
      ...(entry.metadata !== undefined ? { metadata: entry.metadata } : {}),
    },
  });
}
