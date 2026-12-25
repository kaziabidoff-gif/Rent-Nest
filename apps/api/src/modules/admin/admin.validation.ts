import {
  ListingStatus,
  ListingType,
  ModerationDecision,
  ProviderVerificationStatus,
  UserRole,
} from "@prisma/client";
import { isUuid } from "../../core/uuid";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  type AuditAction,
  type AuditTargetType,
} from "./admin.audit";
import { ValidationError, type FieldIssue } from "../../core/errors";

/** Runtime validation for admin requests. Every parser throws ValidationError (400) with field details. */

export type Page = { page: number; limit: number; skip: number };
export type Audience = "ALL" | "CUSTOMERS" | "PROVIDERS" | "ADMINS";

const AUDIENCES: readonly Audience[] = ["ALL", "CUSTOMERS", "PROVIDERS", "ADMINS"];
const MAX_LIMIT = 100;

function text(query: Record<string, unknown>, key: string): string | undefined {
  const value = query[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function enumValue<T extends string>(
  issues: FieldIssue[],
  value: unknown,
  field: string,
  allowed: readonly T[],
): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "string" && (allowed as readonly string[]).includes(value))
    return value as T;
  issues.push({ field, message: `Must be one of: ${allowed.join(", ")}.` });
  return undefined;
}

function optionalString(
  issues: FieldIssue[],
  body: Record<string, unknown>,
  field: string,
  max: number,
  { nullable = false, required = false } = {},
) {
  const value = body[field];
  if (value === undefined) return undefined;
  if (value === null && nullable) return null;
  if (typeof value !== "string") {
    issues.push({ field, message: "Must be text." });
    return undefined;
  }
  const trimmed = value.trim();
  if (required && trimmed === "") issues.push({ field, message: "Is required." });
  else if (trimmed.length > max)
    issues.push({ field, message: `Must be at most ${max} characters.` });
  return nullable && trimmed === "" ? null : trimmed;
}

function fail(issues: FieldIssue[]): void {
  if (issues.length) throw new ValidationError(issues);
}

export function parsePage(query: Record<string, unknown>, defaultLimit = 20): Page {
  const issues: FieldIssue[] = [];
  const read = (key: string, fallback: number, max: number) => {
    const raw = text(query, key);
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > max) {
      issues.push({ field: key, message: `Must be a whole number from 1 to ${max}.` });
      return fallback;
    }
    return value;
  };
  const page = read("page", 1, 10_000);
  const limit = read("limit", defaultLimit, MAX_LIMIT);
  fail(issues);
  return { page, limit, skip: (page - 1) * limit };
}

export function parseUserFilters(query: Record<string, unknown>) {
  const issues: FieldIssue[] = [];
  const q = text(query, "q");
  if (q && q.length > 100) issues.push({ field: "q", message: "Must be at most 100 characters." });
  const role = enumValue(issues, text(query, "role"), "role", Object.values(UserRole));
  const status = enumValue(issues, text(query, "status"), "status", [
    "active",
    "inactive",
  ] as const);
  fail(issues);
  return { q, role, status, ...parsePage(query) };
}

export function parseProviderFilters(query: Record<string, unknown>) {
  const issues: FieldIssue[] = [];
  const raw = text(query, "status") ?? ProviderVerificationStatus.PENDING;
  const status =
    raw === "ALL"
      ? undefined
      : enumValue(issues, raw, "status", Object.values(ProviderVerificationStatus));
  fail(issues);
  return { status, ...parsePage(query) };
}

export function parseListingFilters(query: Record<string, unknown>) {
  const issues: FieldIssue[] = [];
  const raw = text(query, "status") ?? ListingStatus.PENDING_REVIEW;
  const status =
    raw === "ALL" ? undefined : enumValue(issues, raw, "status", Object.values(ListingStatus));
  const type = enumValue(issues, text(query, "type"), "type", Object.values(ListingType));
  const q = text(query, "q");
  if (q && q.length > 100) issues.push({ field: "q", message: "Must be at most 100 characters." });
  fail(issues);
  // Homes waiting for a change to be approved keep their own status, so they are asked for separately.
  const changes = text(query, "changes") === "true";
  return { status: changes ? undefined : status, type, q, changes, ...parsePage(query) };
}

export type UserUpdate = {
  firstName?: string;
  lastName?: string | null;
  phone?: string | null;
  isActive?: boolean;
};

export function parseUserUpdate(body: unknown): UserUpdate {
  if (!isRecord(body))
    throw new ValidationError([{ field: "body", message: "Must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  const update: UserUpdate = {};
  const firstName = optionalString(issues, body, "firstName", 100, { required: true });
  if (firstName !== undefined && firstName !== null) update.firstName = firstName;
  const lastName = optionalString(issues, body, "lastName", 100, { nullable: true });
  if (lastName !== undefined) update.lastName = lastName;
  const phone = optionalString(issues, body, "phone", 32, { nullable: true });
  if (typeof phone === "string" && !/^\+?[0-9 ()-]{6,32}$/.test(phone))
    issues.push({
      field: "phone",
      message: "Must be a phone number (digits, spaces, +, - or brackets).",
    });
  if (phone !== undefined) update.phone = phone;
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean")
      issues.push({ field: "isActive", message: "Must be true or false." });
    else update.isActive = body.isActive;
  }
  if (!issues.length && Object.keys(update).length === 0)
    issues.push({
      field: "body",
      message: "Send at least one of firstName, lastName, phone or isActive.",
    });
  fail(issues);
  return update;
}

export function parseRoles(body: unknown): UserRole[] {
  const roles = isRecord(body) ? body.roles : undefined;
  if (
    !Array.isArray(roles) ||
    roles.some(
      (role) => typeof role !== "string" || !(Object.values(UserRole) as string[]).includes(role),
    )
  ) {
    throw new ValidationError([
      { field: "roles", message: `Must be a list of: ${Object.values(UserRole).join(", ")}.` },
    ]);
  }
  // CUSTOMER is the base role every account keeps.
  return [...new Set<UserRole>([UserRole.CUSTOMER, ...(roles as UserRole[])])];
}

export function parseProviderDecision(body: unknown) {
  if (!isRecord(body))
    throw new ValidationError([{ field: "body", message: "Must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  const status = enumValue(
    issues,
    body.status,
    "status",
    Object.values(ProviderVerificationStatus),
  );
  if (body.status === undefined) issues.push({ field: "status", message: "Is required." });
  const notes = optionalString(issues, body, "notes", 2000, { nullable: true }) ?? null;
  if (status === ProviderVerificationStatus.REJECTED && !notes)
    issues.push({ field: "notes", message: "Give a reason when rejecting a provider." });
  fail(issues);
  return { status: status as ProviderVerificationStatus, notes };
}

export function parseIdCheck(body: unknown) {
  if (!isRecord(body) || typeof body.checked !== "boolean")
    throw new ValidationError([{ field: "checked", message: "Must be true or false." }]);
  return body.checked;
}

export function parseChangeDecision(body: unknown) {
  if (!isRecord(body) || typeof body.approve !== "boolean")
    throw new ValidationError([{ field: "approve", message: "Must be true or false." }]);
  const issues: FieldIssue[] = [];
  const reason = optionalString(issues, body, "reason", 2000, { nullable: true }) ?? null;
  if (!body.approve && !reason)
    issues.push({ field: "reason", message: "Tell the owner why the change was not approved." });
  fail(issues);
  return { approve: body.approve, reason };
}

export function parseListingDecision(body: unknown) {
  if (!isRecord(body))
    throw new ValidationError([{ field: "body", message: "Must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  const decision = enumValue(issues, body.decision, "decision", Object.values(ModerationDecision));
  if (body.decision === undefined) issues.push({ field: "decision", message: "Is required." });
  const reason = optionalString(issues, body, "reason", 2000, { nullable: true }) ?? null;
  if (decision && decision !== ModerationDecision.APPROVED && !reason)
    issues.push({ field: "reason", message: "Give a reason for rejecting or flagging a listing." });
  fail(issues);
  return { decision: decision as ModerationDecision, reason };
}

export function parseBroadcast(body: unknown) {
  if (!isRecord(body))
    throw new ValidationError([{ field: "body", message: "Must be a JSON object." }]);
  const issues: FieldIssue[] = [];
  const title = optionalString(issues, body, "title", 191, { required: true });
  if (title === undefined) issues.push({ field: "title", message: "Is required." });
  const message = optionalString(issues, body, "message", 5000, { required: true });
  if (message === undefined) issues.push({ field: "message", message: "Is required." });
  const audience = enumValue(issues, body.audience, "audience", AUDIENCES);
  let userIds: string[] | undefined;
  if (body.userIds !== undefined) {
    if (
      !Array.isArray(body.userIds) ||
      body.userIds.length === 0 ||
      body.userIds.length > 500 ||
      !body.userIds.every(isUuid)
    ) {
      issues.push({ field: "userIds", message: "Must be a list of 1 to 500 user IDs." });
    } else userIds = [...new Set(body.userIds as string[])];
  }
  if (!audience && !userIds)
    issues.push({ field: "audience", message: "Choose an audience or at least one user." });
  if (audience && userIds)
    issues.push({ field: "audience", message: "Send either an audience or user IDs, not both." });
  fail(issues);
  return { title: title as string, message: message as string, audience, userIds };
}

export type AuditFilters = Page & {
  adminId?: string;
  action?: AuditAction;
  targetType?: AuditTargetType;
  from?: Date;
  to?: Date;
};

export function parseAuditFilters(query: Record<string, unknown>): AuditFilters {
  const issues: FieldIssue[] = [];
  const adminId = text(query, "adminId");
  if (adminId && !isUuid(adminId)) issues.push({ field: "adminId", message: "Must be a user ID." });
  const action = enumValue(issues, text(query, "action"), "action", AUDIT_ACTIONS);
  const targetType = enumValue(issues, text(query, "targetType"), "targetType", AUDIT_TARGET_TYPES);
  const date = (key: string, endOfDay: boolean) => {
    const raw = text(query, key);
    if (!raw) return undefined;
    const value = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(raw) && endOfDay ? `${raw}T23:59:59.999Z` : raw,
    );
    if (Number.isNaN(value.getTime())) {
      issues.push({ field: key, message: "Must be a date such as 2026-12-31." });
      return undefined;
    }
    return value;
  };
  const from = date("from", false);
  const to = date("to", true);
  fail(issues);
  return { adminId, action, targetType, from, to, ...parsePage(query) };
}
