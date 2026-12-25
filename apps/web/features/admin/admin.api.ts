import { apiEnvelope, apiRequest, type Pagination } from "@/shared/api/client";
import { type Listing, type ListingStatus, type ListingType } from "../listings/listings.types";

/** Client for /api/v1/admin. The API enforces the ADMIN role; nothing here grants access. */

export type UserRole = "CUSTOMER" | "PROVIDER" | "ADMIN";
export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type ModerationDecision = "APPROVED" | "REJECTED" | "FLAGGED";
export type Audience = "ALL" | "CUSTOMERS" | "PROVIDERS" | "ADMINS";

export type HostStatus = "NONE" | "PENDING" | "VERIFIED" | "REJECTED";
export type AppUser = {
  id: string;
  clerkUserId: string;
  email: string;
  firstName: string;
  lastName: string | null;
  roles: UserRole[];
  isActive: boolean;
  hostStatus: HostStatus;
};

export type AdminUserSummary = {
  id: string;
  email: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  profileImageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  roles: UserRole[];
  providerProfile: {
    id: string;
    businessName: string | null;
    verificationStatus: VerificationStatus;
  } | null;
};

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  notificationType: string;
  isRead: boolean;
  createdAt: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
};

export type AdminUserDetail = AdminUserSummary & {
  clerkUserId: string;
  updatedAt: string;
  providerProfile:
    | (AdminUserSummary["providerProfile"] & {
        verificationNotes: string | null;
        verifiedAt: string | null;
        createdAt: string;
        listings: Array<{
          id: string;
          title: string;
          status: ListingStatus;
          listingType: ListingType;
          city: string;
          area: string | null;
          updatedAt: string;
        }>;
      })
    | null;
  notifications: NotificationItem[];
  _count: {
    favorites: number;
    notifications: number;
    bookings: number;
    reviews: number;
    moderationRecords: number;
  };
};

export type PersonName = { id: string; firstName: string; lastName: string | null };

export type ModerationRecord = {
  id: string;
  decision: ModerationDecision;
  reason: string | null;
  createdAt: string;
  admin: PersonName;
  listing?: { id: string; title: string; status?: ListingStatus };
};

export type AdminOverview = {
  users: number;
  newUsers7d: number;
  inactiveUsers: number;
  admins: number;
  owners: number;
  tenants: number;
  providersPending: number;
  providersVerified: number;
  listings: Record<ListingStatus, number>;
  bookings: number;
  payments: number;
  openReports: number;
  flaggedReviews: number;
  pendingChanges: number;
  listingReports: number;
  recentDecisions: ModerationRecord[];
};

export type AdminProvider = {
  id: string;
  businessName: string | null;
  verificationStatus: VerificationStatus;
  verificationNotes: string | null;
  verifiedAt: string | null;
  createdAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string | null;
    phone: string | null;
    isActive: boolean;
  } | null;
  _count: { listings: number };
  // Host application (spec 11 §9.1)
  hostingTypes: string[] | null;
  bio: string | null;
  city: string | null;
  area: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
};

export type AdminProviderDetail = AdminProvider & {
  hasDocument: boolean;
  documentUrl: string | null;
  idCheckedAt: string | null;
};

export type ListingReport = {
  id: string;
  reason: string;
  createdAt: string;
  listing: { id: string; title: string; status: ListingStatus };
  reporter: { email: string };
};

export type AuditEntry = {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  admin: { id: string; firstName: string; lastName: string | null; email: string };
};

export type AdminListingSummary = {
  id: string;
  title: string;
  listingType: ListingType;
  propertyType: string;
  status: ListingStatus;
  city: string;
  area: string | null;
  price: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
  provider: {
    id: string;
    businessName: string | null;
    verificationStatus: VerificationStatus;
    user: { id: string; firstName: string; lastName: string | null; email: string };
  };
  _count: { media: number };
  check: "PAYMENT" | "CONTACT" | "FEW_PHOTOS" | "NO_MAP_POINT" | "FINE";
};

export type AdminListingDetail = {
  listing: Listing;
  provider: {
    id: string;
    businessName: string | null;
    verificationStatus: VerificationStatus;
    user: {
      id: string;
      firstName: string;
      lastName: string | null;
      email: string;
      phone: string | null;
    };
  } | null;
  history: ModerationRecord[];
};

export type Paged<T> = { data: T[]; pagination: Pagination };

const json = (data: unknown): RequestInit => ({ body: JSON.stringify(data) });

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== undefined && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : "";
}

const page = <T>(path: string, token: string) =>
  apiEnvelope<T[], { pagination: Pagination }>(path, token) as Promise<Paged<T>>;

export const adminApi = {
  me: (token: string) => apiRequest<AppUser>("/api/v1/auth/me", token),
  overview: (token: string) => apiRequest<AdminOverview>("/api/v1/admin/overview", token),

  users: (token: string, filters: { q?: string; role?: string; status?: string; page?: number }) =>
    page<AdminUserSummary>(`/api/v1/admin/users${qs(filters)}`, token),
  user: (token: string, id: string) =>
    apiRequest<AdminUserDetail>(`/api/v1/admin/users/${encodeURIComponent(id)}`, token),
  updateUser: (
    token: string,
    id: string,
    changes: {
      firstName?: string;
      lastName?: string | null;
      phone?: string | null;
      isActive?: boolean;
    },
  ) =>
    apiRequest<AdminUserSummary>(`/api/v1/admin/users/${encodeURIComponent(id)}`, token, {
      method: "PATCH",
      ...json(changes),
    }),
  setRoles: (token: string, id: string, roles: UserRole[]) =>
    apiRequest<AdminUserSummary>(`/api/v1/admin/users/${encodeURIComponent(id)}/roles`, token, {
      method: "PUT",
      ...json({ roles }),
    }),

  providers: (token: string, filters: { status?: string; page?: number }) =>
    page<AdminProvider>(`/api/v1/admin/providers${qs(filters)}`, token),
  provider: (token: string, id: string) =>
    apiRequest<AdminProviderDetail>(`/api/v1/admin/providers/${encodeURIComponent(id)}`, token),
  audit: (
    token: string,
    filters: {
      adminId?: string;
      action?: string;
      targetType?: string;
      from?: string;
      to?: string;
      page?: number;
    },
  ) => page<AuditEntry>(`/api/v1/admin/audit${qs(filters)}`, token),
  decideProvider: (token: string, id: string, status: VerificationStatus, notes: string | null) =>
    apiRequest<AdminProvider>(`/api/v1/admin/providers/${encodeURIComponent(id)}`, token, {
      method: "PATCH",
      ...json({ status, notes }),
    }),

  listings: (
    token: string,
    filters: { status?: string; type?: string; q?: string; changes?: string; page?: number },
  ) => page<AdminListingSummary>(`/api/v1/admin/listings${qs(filters)}`, token),
  listing: (token: string, id: string) =>
    apiRequest<AdminListingDetail>(`/api/v1/admin/listings/${encodeURIComponent(id)}`, token),
  decideListing: (token: string, id: string, decision: ModerationDecision, reason: string | null) =>
    apiRequest<{ listingId: string; status: ListingStatus }>(
      `/api/v1/admin/listings/${encodeURIComponent(id)}/decision`,
      token,
      { method: "POST", ...json({ decision, reason }) },
    ),

  setIdChecked: (token: string, providerId: string, checked: boolean) =>
    apiRequest<unknown>(
      `/api/v1/admin/providers/${encodeURIComponent(providerId)}/id-check`,
      token,
      {
        method: "PATCH",
        ...json({ checked }),
      },
    ),
  decideChange: (token: string, id: string, approve: boolean, reason: string | null) =>
    apiRequest<unknown>(`/api/v1/admin/listings/${encodeURIComponent(id)}/changes`, token, {
      method: "POST",
      ...json({ approve, reason }),
    }),

  listingReports: (token: string) => apiRequest<ListingReport[]>("/api/v1/listing-reports", token),
  decideListingReport: (token: string, id: string, decision: "HIDE" | "DISMISS") =>
    apiRequest<unknown>(`/api/v1/listing-reports/${encodeURIComponent(id)}`, token, {
      method: "PATCH",
      ...json({ decision }),
    }),

  notify: (
    token: string,
    input: { title: string; message: string; audience?: Audience; userIds?: string[] },
  ) =>
    apiRequest<{ sent: number }>("/api/v1/admin/notifications", token, {
      method: "POST",
      ...json(input),
    }),
  moderation: (token: string, pageNumber = 1) =>
    page<ModerationRecord>(`/api/v1/admin/moderation${qs({ page: pageNumber })}`, token),
};

export function fullName(
  person: { firstName: string; lastName: string | null } | null | undefined,
) {
  if (!person) return "Unknown";
  return [person.firstName, person.lastName].filter(Boolean).join(" ") || "Unnamed user";
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
