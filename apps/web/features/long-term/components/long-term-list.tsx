"use client";

import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getMyListings, submitLongTermListingForReview } from "../long-term.api";
import { type Listing } from "@/features/listings/listings.types";
import { formatMoney } from "@/features/listings/listing-format";
import { EmptyState, ErrorState, Skeleton } from "@/shared/ui/states";
import { ListingRow } from "@/features/listings/components/listing-row";

/** The host's long-term homes: list first, with the form on its own page (audit P2). */
export function LongTermList({ saved }: { saved?: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const confirm = useConfirm();
  const [listings, setListings] = useState<Listing[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [submittedTitle, setSubmittedTitle] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const token = await getToken();
      if (!token) throw new Error("no token");
      setListings(
        (await getMyListings(token)).filter((listing) => listing.listingType === "LONG_TERM"),
      );
      setState("ready");
    } catch {
      setState("error");
    }
  }, [getToken]);

  async function submitForReview(listing: Listing) {
    if (
      !(await confirm({
        title: `Submit "${listing.title}" for review?`,
        message: "You won't be able to edit it while an admin reviews it.",
        confirmLabel: "Submit for review",
      }))
    )
      return;
    setSubmittingId(listing.id);
    setActionError("");
    setSubmittedTitle("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const updated = await submitLongTermListingForReview(token, listing.id);
      setListings((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setSubmittedTitle(updated.title);
    } catch (caught) {
      setActionError(
        caught instanceof Error ? caught.message : "The listing could not be submitted for review.",
      );
    } finally {
      setSubmittingId(null);
    }
  }

  useEffect(() => {
    // Starting a fetch from an effect is the intended pattern; state is set from its callbacks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isLoaded && isSignedIn) void load();
  }, [isLoaded, isSignedIn, load]);

  return (
    <>
      <div className="provider-head">
        <div>
          <h1>Long-term listings</h1>
          <p className="muted">
            Homes and rooms for rent by the month. Create a draft, add photos, or update a rejected
            listing before resubmitting it.
          </p>
        </div>
        <Link className="button" href="/host/listings/new">
          + New listing
        </Link>
      </div>
      {saved === "updated" && !submittedTitle && (
        <div className="form-banner success" role="status">
          Listing updated.
        </div>
      )}
      {(saved === "submitted" || submittedTitle) && (
        <div className="form-banner success" role="status">
          {submittedTitle
            ? `"${submittedTitle}" was submitted for review.`
            : "Listing submitted for review."}{" "}
          An admin will check it before it goes live.
        </div>
      )}
      {actionError && (
        <p role="alert" className="provider-alert">
          {actionError}
        </p>
      )}
      {state === "loading" && (
        <div aria-busy="true">
          <Skeleton height={96} />
        </div>
      )}
      {state === "error" && <ErrorState onRetry={() => void load()} />}
      {state === "ready" && listings.length === 0 && (
        <EmptyState
          title="No long-term listings yet"
          body="Create your first draft, add photos, and an admin will review it before it goes live."
          action={{ label: "Create your first listing", href: "/host/listings/new" }}
        />
      )}
      {state === "ready" && listings.length > 0 && (
        <ul className="venue-list">
          {listings.map((listing) => (
            <ListingRow
              key={listing.id}
              listing={listing}
              actions={
                <>
                  {listing.status === "PUBLISHED" && (
                    <Link href={`/listings/${listing.id}`}>View live</Link>
                  )}
                  {(listing.status === "DRAFT" || listing.status === "REJECTED") && (
                    <>
                      <Link href={`/host/listings/${listing.id}/edit`}>Edit</Link>
                      <button
                        type="button"
                        className="link-action"
                        disabled={submittingId !== null}
                        onClick={() => void submitForReview(listing)}
                      >
                        {submittingId === listing.id
                          ? "Submitting…"
                          : listing.status === "REJECTED"
                            ? "Resubmit for review"
                            : "Submit for review"}
                      </button>
                    </>
                  )}
                </>
              }
            >
              <p className="muted">
                {listing.area ? `${listing.area}, ` : ""}
                {listing.city}
              </p>
              <p>
                <strong>{formatMoney(listing.price)}</strong> / month · {listing.media.length}{" "}
                {listing.media.length === 1 ? "media item" : "media items"}
              </p>
            </ListingRow>
          ))}
        </ul>
      )}
    </>
  );
}
