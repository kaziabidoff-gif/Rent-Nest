import { ApiError, apiRequest, jsonBody } from "@/shared/api/client";
import { type MediaKind, type ListingMediaItem } from "../listings/listings.types";

export type MediaPresignResult = {
  uploadUrl: string;
  storageKey: string;
  fileUrl: string;
  mediaType: MediaKind;
  expiresInSeconds: number;
};

const mediaPath = (id: string) => `/api/v1/listings/${encodeURIComponent(id)}/media`;

export function presignListingMedia(
  token: string,
  listingId: string,
  file: { fileName: string; contentType: string; sizeBytes: number },
): Promise<MediaPresignResult> {
  return apiRequest<MediaPresignResult>(`${mediaPath(listingId)}/presign`, token, {
    method: "POST",
    body: jsonBody(file),
  });
}

export function confirmListingMedia(
  token: string,
  listingId: string,
  data: { storageKey: string; fileUrl: string; mediaType: MediaKind; isPrimary?: boolean },
): Promise<ListingMediaItem> {
  return apiRequest<ListingMediaItem>(mediaPath(listingId), token, {
    method: "POST",
    body: jsonBody(data),
  });
}

export async function reorderListingMedia(
  token: string,
  listingId: string,
  items: Array<{ id: string; displayOrder: number; isPrimary?: boolean }>,
): Promise<ListingMediaItem[]> {
  return (
    await apiRequest<{ media: ListingMediaItem[] }>(`${mediaPath(listingId)}/reorder`, token, {
      method: "PATCH",
      body: jsonBody({ items }),
    })
  ).media;
}

export async function deleteListingMedia(
  token: string,
  listingId: string,
  mediaId: string,
): Promise<ListingMediaItem[]> {
  return (
    await apiRequest<{ media: ListingMediaItem[] }>(
      `${mediaPath(listingId)}/${encodeURIComponent(mediaId)}`,
      token,
      { method: "DELETE" },
    )
  ).media;
}

/** Direct browser-to-storage (Tigris or R2) PUT using the presigned URL; XHR is used because fetch cannot report upload progress. */
export function uploadFileToStorage(
  uploadUrl: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      // S3-compatible stores (R2, Tigris) explain rejections in an XML body: <Code>SignatureDoesNotMatch</Code><Message>…</Message>.
      const tag = (name: string) =>
        xhr.responseText.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];
      const code = tag("Code"),
        detail = tag("Message");
      reject(
        new ApiError(
          xhr.status,
          "STORAGE_UPLOAD_FAILED",
          `Cloud storage rejected the upload (${xhr.status}${code ? ` ${code}` : ""})${detail ? `: ${detail}` : "."}`,
        ),
      );
    };
    xhr.onerror = () =>
      reject(
        new ApiError(
          0,
          "STORAGE_UPLOAD_FAILED",
          "The file could not reach cloud storage. Check the storage bucket's CORS policy and your connection.",
        ),
      );
    xhr.send(file);
  });
}
