"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { getProviderListings } from "../venues.api";
import { type Listing } from "@/features/listings/listings.types";
import {
  CATEGORY_LABELS,
  durationRange,
  formatMoney,
  priceSuffix,
} from "@/features/listings/listing-format";
import { ListingRow } from "@/features/listings/components/listing-row";
import { ArchiveButton } from "./archive-button";

const SAVED_MESSAGES: Record<string, string> = {
  draft: "Your venue was saved as a draft.",
  submitted: "Your venue was submitted for review. An admin will check it before it goes live.",
};

export function VenueList({ savedState }: { savedState?: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    savedState ? (SAVED_MESSAGES[savedState] ?? null) : null,
  );

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token)
          throw new ApiError(
            401,
            "UNAUTHENTICATED",
            "Your session has expired. Please sign in again.",
          );
        const items = await getProviderListings(token);
        if (!cancelled) {
          setListings(items.filter((item) => item.listingType === "SHORT_TERM"));
          setLoadState("ready");
        }
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof ApiError ? caught.message : "Your venues could not be loaded.",
          );
          setLoadState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken]);

  if (!isLoaded)
    return (
      <div className="panel">
        <p>Loading your account…</p>
      </div>
    );
  if (!isSignedIn)
    return (
      <div className="panel">
        <h1>Sign in required</h1>
        <p>Sign in to manage your venues and stays.</p>
        <Link className="button" href="/sign-in">
          Sign in
        </Link>
      </div>
    );

  function replaceListing(updated: Listing) {
    setListings((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    setNotice(`"${updated.title}" was archived.`);
    setError(null);
  }

  return (
    <>
      <div className="provider-head">
        <div>
          <div className="eyebrow">Provider</div>
          <h1>Your venues and stays</h1>
          <p className="muted">
            Create short-term listings, save drafts, submit them for review, and archive ones you no
            longer offer.
          </p>
        </div>
        <Link className="button" href="/host/venues/new">
          + New venue
        </Link>
      </div>

      {notice && (
        <div className="form-banner success" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="form-banner error" role="alert">
          {error}
        </div>
      )}

      {loadState === "loading" && (
        <div className="panel">
          <p>Loading your venues…</p>
        </div>
      )}
      {loadState === "ready" && listings.length === 0 && (
        <div className="panel">
          <h2>No venues yet</h2>
          <p className="muted">
            List a turf, party hall, resort or any other short-term space to get started.
          </p>
          <Link className="button" href="/host/venues/new">
            Create your first venue
          </Link>
        </div>
      )}
      {listings.length > 0 && (
        <ul className="venue-list">
          {listings.map((listing) => {
            const details = listing.shortTermDetails;
            const archived = listing.status === "ARCHIVED";
            return (
              <ListingRow
                key={listing.id}
                listing={listing}
                actions={
                  <>
                    {listing.status === "PUBLISHED" && (
                      <Link href={`/listings/${listing.id}`}>View live</Link>
                    )}
                    {!archived && <Link href={`/host/venues/${listing.id}/edit`}>Edit</Link>}
                    {!archived && (
                      <ArchiveButton
                        listing={listing}
                        onArchived={replaceListing}
                        onError={setError}
                      />
                    )}
                  </>
                }
              >
                <p className="muted">
                  {details ? CATEGORY_LABELS[details.category] : "Short-term"} ·{" "}
                  {listing.area ? `${listing.area}, ` : ""}
                  {listing.city}
                </p>
                <p>
                  <strong>{formatMoney(listing.price)}</strong> {priceSuffix(listing)}
                  {details && (
                    <>
                      {" "}
                      · Up to {details.capacity} people ·{" "}
                      {durationRange(
                        details.durationUnit,
                        details.minimumDuration,
                        details.maximumDuration,
                      )}
                    </>
                  )}
                </p>
              </ListingRow>
            );
          })}
        </ul>
      )}
    </>
  );
}
