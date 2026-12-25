"use client";
import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import { useState } from "react";
import { ApiError } from "@/shared/api/client";
import { updateShortTermListing } from "../venues.api";
import { type Listing } from "@/features/listings/listings.types";

type ArchiveButtonProps = {
  listing: Pick<Listing, "id" | "title">;
  onArchived: (listing: Listing) => void;
  onError: (message: string) => void;
  /** The endpoint that archives this kind of listing. */
  update?: (token: string, id: string, changes: { status: "ARCHIVED" }) => Promise<Listing>;
};

/** Archives a listing after explicit confirmation. Archived listings are read-only. */
export function ArchiveButton({
  listing,
  onArchived,
  onError,
  update = updateShortTermListing,
}: ArchiveButtonProps) {
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  async function archive() {
    const confirmed = await confirm({
      title: `Archive "${listing.title}"?`,
      message: "It will be removed from search and can no longer be edited.",
      confirmLabel: "Archive",
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const token = await getToken();
      if (!token)
        throw new ApiError(
          401,
          "UNAUTHENTICATED",
          "Your session has expired. Please sign in again.",
        );
      onArchived(await update(token, listing.id, { status: "ARCHIVED" }));
    } catch (error) {
      onError(error instanceof ApiError ? error.message : "The listing could not be archived.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className="link-button danger"
      onClick={() => void archive()}
      disabled={busy}
    >
      {busy ? "Archiving…" : "Archive"}
    </button>
  );
}
