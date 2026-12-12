import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MediaType } from "@prisma/client";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_MEDIA_PER_LISTING = 15;
export const MAX_VIDEOS_PER_LISTING = 2;
export const PRESIGNED_UPLOAD_TTL_SECONDS = 15 * 60;

const allowedMimeTypes: Record<string, { mediaType: MediaType; maxBytes: number; extension: string }> = {
  "image/jpeg": { mediaType: MediaType.IMAGE, maxBytes: MAX_IMAGE_BYTES, extension: "jpg" },
  "image/png": { mediaType: MediaType.IMAGE, maxBytes: MAX_IMAGE_BYTES, extension: "png" },
  "image/webp": { mediaType: MediaType.IMAGE, maxBytes: MAX_IMAGE_BYTES, extension: "webp" },
  "video/mp4": { mediaType: MediaType.VIDEO, maxBytes: MAX_VIDEO_BYTES, extension: "mp4" },
  "video/webm": { mediaType: MediaType.VIDEO, maxBytes: MAX_VIDEO_BYTES, extension: "webm" },
};

export type MediaUploadInput = { fileName: string; contentType: string; sizeBytes: number; mediaType: MediaType; extension: string };
export type MediaValidationIssue = { field: string; message: string };

/** Validates an upload request's file name, MIME type and byte size against the spec's limits. */
export function validateMediaUpload(value: unknown): { data?: MediaUploadInput; errors: MediaValidationIssue[] } {
  const errors: MediaValidationIssue[] = [];
  const input = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const fileName = typeof input.fileName === "string" ? input.fileName.trim() : "";
  if (!fileName || fileName.length > 255) errors.push({ field: "fileName", message: "Provide a file name of 255 characters or fewer." });
  const contentType = typeof input.contentType === "string" ? input.contentType.trim().toLowerCase() : "";
  const rule = allowedMimeTypes[contentType];
  if (!rule) errors.push({ field: "contentType", message: "Only JPEG, PNG, WebP images and MP4, WebM videos are supported." });
  const sizeBytes = input.sizeBytes;
  if (typeof sizeBytes !== "number" || !Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    errors.push({ field: "sizeBytes", message: "File size must be a positive whole number of bytes." });
  } else if (rule && sizeBytes > rule.maxBytes) {
    errors.push({ field: "sizeBytes", message: rule.mediaType === MediaType.IMAGE ? "Images must be 10 MB or smaller." : "Videos must be 50 MB or smaller." });
  }
  if (errors.length || !rule || typeof sizeBytes !== "number") return { errors };
  return { errors, data: { fileName, contentType, sizeBytes, mediaType: rule.mediaType, extension: rule.extension } };
}

export function mediaRuleFor(contentType: string | undefined) {
  return contentType ? allowedMimeTypes[contentType.split(";")[0]?.trim().toLowerCase() ?? ""] : undefined;
}

/** Produces a URL- and key-safe file name; the extension always comes from the validated MIME type. */
export function sanitizeFileName(fileName: string, extension: string) {
  const base = fileName.replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return `${base || "file"}.${extension}`;
}

export type StoredObjectInfo = { contentType: string | undefined; sizeBytes: number | undefined };

export interface MediaStorage {
  isConfigured(): boolean;
  publicUrlFor(storageKey: string): string;
  createPresignedPutUrl(storageKey: string, contentType: string, sizeBytes: number, expiresInSeconds: number): Promise<string>;
  /** Returns null when the object does not exist. */
  headObject(storageKey: string): Promise<StoredObjectInfo | null>;
  deleteObject(storageKey: string): Promise<void>;
}

export class MediaStorageNotConfiguredError extends Error {
  constructor() { super("Cloudflare R2 storage is not configured."); }
}

type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicBaseUrl: string };

function readConfig(env: NodeJS.ProcessEnv): R2Config | null {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = env.R2_BUCKET_NAME?.trim();
  const publicBaseUrl = env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl };
}

/**
 * Cloudflare R2 storage through the S3-compatible API. The client is created lazily so the API
 * starts (and tests run) without R2 credentials; operations then fail with MediaStorageNotConfiguredError.
 */
export function createR2Storage(env: NodeJS.ProcessEnv = process.env): MediaStorage {
  let client: S3Client | null = null;
  function connection() {
    const config = readConfig(env);
    if (!config) throw new MediaStorageNotConfiguredError();
    client ??= new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
    return { client, config };
  }

  return {
    isConfigured: () => readConfig(env) !== null,
    publicUrlFor(storageKey) {
      return `${connection().config.publicBaseUrl}/${storageKey}`;
    },
    async createPresignedPutUrl(storageKey, contentType, sizeBytes, expiresInSeconds) {
      const { client, config } = connection();
      // Content-Type and Content-Length are signed, so the browser must upload exactly the declared file.
      const command = new PutObjectCommand({ Bucket: config.bucket, Key: storageKey, ContentType: contentType, ContentLength: sizeBytes });
      return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
    },
    async headObject(storageKey) {
      const { client, config } = connection();
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: storageKey }));
        return { contentType: result.ContentType, sizeBytes: result.ContentLength };
      } catch (error) {
        const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 404 || (error as { name?: string }).name === "NotFound") return null;
        throw error;
      }
    },
    async deleteObject(storageKey) {
      const { client, config } = connection();
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: storageKey }));
    },
  };
}

export const r2Storage = createR2Storage();
