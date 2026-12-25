"use client";

import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import { useRef, useState, type DragEvent } from "react";
import {
  confirmListingMedia,
  deleteListingMedia,
  presignListingMedia,
  reorderListingMedia,
  uploadFileToStorage,
} from "../media.api";
import { type ListingMediaItem } from "@/features/listings/listings.types";
import {
  ACCEPT,
  RULES,
  MAX_ITEMS,
  MAX_VIDEOS,
  type Upload,
  stageLabel,
  describeError,
  sortMedia,
} from "./media-rules";
import "./media.css";

type Props = {
  listingId: string;
  media: ListingMediaItem[];
  editable: boolean;
  /** Photos of a live home that leave the public page once an admin approves. */
  removedMediaIds?: string[];
  /** True for an approved home, where removing a public photo waits for an admin. */
  live?: boolean;
  onMediaChange: (media: ListingMediaItem[]) => void;
};

export function MediaManager({
  listingId,
  media,
  editable,
  removedMediaIds = [],
  live = false,
  onMediaChange,
}: Props) {
  const { getToken } = useAuth();
  const confirm = useConfirm();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const ordered = sortMedia(media);
  const videoCount = ordered.filter((item) => item.mediaType === "VIDEO").length;
  const uploading = uploads.some((upload) => upload.stage !== "done" && upload.stage !== "error");

  async function token() {
    const value = await getToken();
    if (!value) throw new Error("Your session has expired. Sign in again.");
    return value;
  }

  function patchUpload(key: string, change: Partial<Upload>) {
    setUploads((current) =>
      current.map((upload) => (upload.key === key ? { ...upload, ...change } : upload)),
    );
  }

  /** Client-side checks mirror the API rules so obvious mistakes fail before any request. */
  function checkFiles(files: File[]) {
    const accepted: Array<{ file: File; key: string }> = [];
    const rejected: Upload[] = [];
    let items = ordered.length;
    let videos = videoCount;
    for (const file of files) {
      const rule = RULES[file.type];
      const key = `${file.name}-${file.size}-${crypto.randomUUID()}`;
      let problem = "";
      if (!rule) problem = "Unsupported type. Use JPEG, PNG, WebP, MP4 or WebM.";
      else if (file.size > rule.maxBytes)
        problem =
          rule.kind === "IMAGE"
            ? "Images must be 10 MB or smaller."
            : "Videos must be 50 MB or smaller.";
      else if (items >= MAX_ITEMS)
        problem = `A listing can have at most ${MAX_ITEMS} photos and videos.`;
      else if (rule.kind === "VIDEO" && videos >= MAX_VIDEOS)
        problem = `A listing can have at most ${MAX_VIDEOS} videos.`;
      if (problem) {
        rejected.push({ key, name: file.name, stage: "error", progress: 0, error: problem });
        continue;
      }
      items += 1;
      if (rule?.kind === "VIDEO") videos += 1;
      accepted.push({ file, key });
    }
    return { accepted, rejected };
  }

  async function handleFiles(list: FileList | null) {
    if (!list?.length || !editable) return;
    setError("");
    const { accepted, rejected } = checkFiles(Array.from(list));
    setUploads((current) => [
      ...current.filter((upload) => upload.stage !== "done" && upload.stage !== "error"),
      ...rejected,
      ...accepted.map(({ file, key }) => ({
        key,
        name: file.name,
        stage: "queued" as const,
        progress: 0,
      })),
    ]);
    // Sequential uploads keep server-side quota checks and display order predictable.
    let current = ordered;
    for (const { file, key } of accepted) {
      try {
        patchUpload(key, { stage: "presigning" });
        const presigned = await presignListingMedia(await token(), listingId, {
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        });
        patchUpload(key, { stage: "uploading" });
        await uploadFileToStorage(presigned.uploadUrl, file, (progress) =>
          patchUpload(key, { progress }),
        );
        patchUpload(key, { stage: "confirming", progress: 100 });
        const created = await confirmListingMedia(await token(), listingId, {
          storageKey: presigned.storageKey,
          fileUrl: presigned.fileUrl,
          mediaType: presigned.mediaType,
        });
        // A newly confirmed cover replaces any previous cover flag locally.
        current = sortMedia([
          ...current.map((item) => (created.isPrimary ? { ...item, isPrimary: false } : item)),
          created,
        ]);
        onMediaChange(current);
        patchUpload(key, { stage: "done" });
      } catch (uploadError) {
        patchUpload(key, { stage: "error", error: describeError(uploadError, "Upload failed.") });
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  async function saveOrder(next: ListingMediaItem[], coverId?: string) {
    setBusy(true);
    setError("");
    try {
      const items = next.map((item, index) => ({
        id: item.id,
        displayOrder: index,
        ...(coverId ? { isPrimary: item.id === coverId } : {}),
      }));
      onMediaChange(await reorderListingMedia(await token(), listingId, items));
    } catch (saveError) {
      setError(describeError(saveError, "The media order could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[target]] = [
      next[target] as ListingMediaItem,
      next[index] as ListingMediaItem,
    ];
    void saveOrder(next);
  }

  async function remove(item: ListingMediaItem) {
    if (
      !(await confirm({
        title: `Delete this ${item.mediaType === "VIDEO" ? "video" : "photo"}?`,
        message:
          live && !item.isPending
            ? "It stays on the public page until an admin approves the removal."
            : "This cannot be undone.",
        confirmLabel: "Delete",
        danger: true,
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      onMediaChange(await deleteListingMedia(await token(), listingId, item.id));
    } catch (deleteError) {
      setError(describeError(deleteError, "The media item could not be deleted."));
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void handleFiles(event.dataTransfer.files);
  }

  return (
    <div className="media-manager">
      <p className="muted media-limits">
        {ordered.length}/{MAX_ITEMS} items · {videoCount}/{MAX_VIDEOS} videos. Photos: JPEG, PNG or
        WebP up to 10 MB. Videos: MP4 or WebM up to 50 MB.
      </p>
      {!editable && (
        <p className="provider-alert">
          Photos and videos cannot be changed while the listing is being reviewed or is hidden.
        </p>
      )}
      {error && (
        <p role="alert" className="provider-alert">
          {error}
        </p>
      )}

      {editable && (
        <div
          className={`media-dropzone ${dragging ? "dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <p>
            <strong>Drag and drop photos or videos here</strong>
          </p>
          <p className="muted">or</p>
          <button
            type="button"
            className="button secondary"
            disabled={uploading || ordered.length >= MAX_ITEMS}
            onClick={() => inputRef.current?.click()}
          >
            Choose files
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(event) => void handleFiles(event.target.files)}
          />
        </div>
      )}

      {uploads.length > 0 && (
        <ul className="media-uploads" aria-live="polite">
          {uploads.map((upload) => (
            <li key={upload.key} className={`media-upload stage-${upload.stage}`}>
              <span className="media-upload-name">{upload.name}</span>
              <span className="media-upload-stage">
                {stageLabel[upload.stage]}
                {upload.stage === "uploading" ? ` ${upload.progress}%` : ""}
              </span>
              {(upload.stage === "uploading" || upload.stage === "confirming") && (
                <progress
                  max={100}
                  value={upload.progress}
                  aria-label={`Upload progress for ${upload.name}`}
                />
              )}
              {upload.error && <span className="field-error">{upload.error}</span>}
            </li>
          ))}
        </ul>
      )}

      {ordered.length === 0 ? (
        <p className="muted">
          No photos or videos yet. The first photo you upload becomes the cover.
        </p>
      ) : (
        <ol className="media-grid">
          {ordered.map((item, index) => (
            <li key={item.id} className={`media-tile ${item.isPrimary ? "is-cover" : ""}`}>
              <div className="media-thumb">
                {item.fileUrl && item.mediaType === "IMAGE" && (
                  <img src={item.fileUrl} alt={`Listing photo ${index + 1}`} loading="lazy" />
                )}
                {item.fileUrl && item.mediaType === "VIDEO" && (
                  <video src={item.fileUrl} muted playsInline preload="metadata" />
                )}
                {item.isPrimary && <span className="media-badge">Cover</span>}
                {item.mediaType === "VIDEO" && <span className="media-badge video">Video</span>}
              </div>
              {item.isPending && <p className="muted">Waiting for approval</p>}
              {removedMediaIds.includes(item.id) && <p className="muted">Removed once approved</p>}
              {editable && (
                <div className="media-actions">
                  <button
                    type="button"
                    disabled={busy || index === 0}
                    onClick={() => move(index, -1)}
                    aria-label="Move earlier"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    disabled={busy || index === ordered.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label="Move later"
                  >
                    →
                  </button>
                  {item.mediaType === "IMAGE" && !item.isPrimary && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveOrder(ordered, item.id)}
                    >
                      Set as cover
                    </button>
                  )}
                  <button
                    type="button"
                    className="danger"
                    disabled={busy || removedMediaIds.includes(item.id)}
                    onClick={() => void remove(item)}
                  >
                    Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
