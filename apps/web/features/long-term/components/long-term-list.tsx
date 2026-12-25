"use client";

import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  getMyListings,
  setHomeStatus,
  submitLongTermListingForReview,
  type HomeStatus,
} from "../long-term.api";
import { type Listing } from "@/features/listings/listings.types";
import { formatMoney } from "@/features/listings/listing-format";
import { EmptyState, ErrorState, Skeleton } from "@/shared/ui/states/states";
import { ListingRow } from "@/features/listings/components/listing-row";

const STATUS_QUESTIONS: Partial<
  Record<HomeStatus, (title: string) => { title: string; message: string; confirmLabel: string }>
> = {
  RENTED: (title) => ({
    title: `Mark "${title}" as rented?`,
    message: "It leaves search at once. You can put it back later.",
    confirmLabel: "Mark as rented",
  }),
  TAKEN_DOWN: (title) => ({
    title: `Take "${title}" down?`,
    message: "It leaves search at once. You can put it back later.",
    confirmLabel: "Take it down",
  }),
};

/** The buttons an approved home gets for its current state. */
function HomeSwitches({
  listing,
  disabled,
  onChange,
}: {
  listing: Listing;
  disabled: boolean;
  onChange: (status: HomeStatus) => void;
}) {
  const button = (status: HomeStatus, label: string) => (
    <button
      type="button"
      className="link-action"
      disabled={disabled}
      onClick={() => onChange(status)}
    >
      {label}
    </button>
  );
  if (listing.status === "PUBLISHED")
    return (
      <>
        {listing.availabilityAskedAt && button("AVAILABLE", "Yes, still available")}
        {button("RENTED", "Mark as rented")}
        {button("TAKEN_DOWN", "Take down")}
      </>
    );
  if (["RENTED", "TAKEN_DOWN", "UNCONFIRMED"].includes(listing.status))
    return button("AVAILABLE", "Put back in search");
  return null;
}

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

  async function changeStatus(listing: Listing, status: HomeStatus) {
    const question = STATUS_QUESTIONS[status];
    if (question && !(await confirm(question(listing.title)))) return;
    setSubmittingId(listing.id);
    setActionError("");
    setSubmittedTitle("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const updated = await setHomeStatus(token, listing.id, status);
      setListings((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The home could not be updated.");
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
                  {listing.status !== "PENDING_REVIEW" && listing.status !== "HIDDEN" && (
                    <Link href={`/host/listings/${listing.id}/edit`}>Edit</Link>
                  )}
                  <HomeSwitches
                    listing={listing}
                    disabled={submittingId !== null}
                    onChange={(status) => void changeStatus(listing, status)}
                  />
                  {(listing.status === "DRAFT" || listing.status === "REJECTED") && (
                    <>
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
              {listing.pendingChange && (
                <p className="provider-success" role="status">
                  Your new price, address or photos are waiting for an admin. Visitors still see the
                  old ones.
                </p>
              )}
              {listing.status === "PUBLISHED" && listing.availabilityAskedAt && (
                <p className="provider-alert">
                  Is it still available? Answer within 7 days of being asked, or it is hidden.
                </p>
              )}
            </ListingRow>
          ))}
        </ul>
      )}
    </>
  );
}
