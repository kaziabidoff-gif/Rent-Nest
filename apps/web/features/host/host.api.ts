import { apiRequest } from "@/shared/api/client";
import { uploadFileToStorage } from "../listings/listings.api";
import type { HostStatus } from "../admin/admin.api";

export const HOSTING_TYPES = ["SPACE", "VENUE", "ACTIVITY", "SKILL", "EXPERIENCE"] as const;
export type HostingType = (typeof HOSTING_TYPES)[number];

export type HostApplication = {
  status: HostStatus;
  notes: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  phone: string | null;
  application: {
    hostingTypes: HostingType[];
    bio: string | null;
    city: string | null;
    area: string | null;
    hasDocument: boolean;
  } | null;
};

export type HostApplicationInput = {
  hostingTypes: HostingType[];
  bio: string;
  city: string;
  area: string;
  phone: string;
  documentKey?: string;
};

export const hostApi = {
  application: (token: string) => apiRequest<HostApplication>("/api/v1/host/application", token),
  submit: (token: string, input: HostApplicationInput) =>
    apiRequest<HostApplication>("/api/v1/host/application", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  /** Uploads the ID/photo straight to private storage and returns the key to send with the application. */
  async uploadDocument(
    token: string,
    file: File,
    onProgress: (percent: number) => void,
  ): Promise<string> {
    const presign = await apiRequest<{ uploadUrl: string; storageKey: string }>(
      "/api/v1/host/application/document/presign",
      token,
      {
        method: "POST",
        body: JSON.stringify({ contentType: file.type, sizeBytes: file.size }),
      },
    );
    await uploadFileToStorage(presign.uploadUrl, file, onProgress);
    return presign.storageKey;
  },
};
