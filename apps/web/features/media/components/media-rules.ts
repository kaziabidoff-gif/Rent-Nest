import { ApiError } from "@/shared/api/client";
import { type ListingMediaItem } from "@/features/listings/listings.types";

/** Upload rules, stage labels and small helpers for the media manager. */

export const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm";
export const MB = 1024 * 1024;
export const RULES: Record<string, { kind: "IMAGE" | "VIDEO"; maxBytes: number }> = {
  "image/jpeg": { kind: "IMAGE", maxBytes: 10 * MB },
  "image/png": { kind: "IMAGE", maxBytes: 10 * MB },
  "image/webp": { kind: "IMAGE", maxBytes: 10 * MB },
  "video/mp4": { kind: "VIDEO", maxBytes: 50 * MB },
  "video/webm": { kind: "VIDEO", maxBytes: 50 * MB },
};
export const MAX_ITEMS = 15;
export const MAX_VIDEOS = 2;

export type UploadStage = "queued" | "presigning" | "uploading" | "confirming" | "done" | "error";
export type Upload = {
  key: string;
  name: string;
  stage: UploadStage;
  progress: number;
  error?: string;
};
export const stageLabel: Record<UploadStage, string> = {
  queued: "Waiting…",
  presigning: "Preparing upload…",
  uploading: "Uploading",
  confirming: "Saving…",
  done: "Uploaded",
  error: "Failed",
};

export function describeError(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.code === "MEDIA_STORAGE_NOT_CONFIGURED") {
    return "Uploads are unavailable: media storage (Tigris or Cloudflare R2) is not configured on the API server (set S3_ENDPOINT and the R2_* variables in apps/api/.env).";
  }
  return error instanceof Error ? error.message : fallback;
}

export function sortMedia(media: ListingMediaItem[]) {
  return [...media].sort((a, b) => a.displayOrder - b.displayOrder);
}
