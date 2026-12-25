"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { getProviderListing } from "../venues.api";
import { type Listing } from "@/features/listings/listings.types";
import { STATUS_LABELS } from "@/features/listings/listing-format";
import { ArchiveButton } from "./archive-button";
import { VenueForm } from "./venue-form";

/** Loads one of the provider's own listings and renders the edit form. */
export function VenueEditor({ listingId }: { listingId: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
        const loaded = await getProviderListing(token, listingId);
        if (!cancelled) setListing(loaded);
      } catch (error) {
        if (!cancelled)
          setLoadError(
            error instanceof ApiError ? error.message : "This listing could not be loaded.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken, listingId]);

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
        <p>Sign in to edit your venues.</p>
        <Link className="button" href="/sign-in">
          Sign in
        </Link>
      </div>
    );
  if (loadError)
    return (
      <div className="panel">
        <h1>Listing unavailable</h1>
        <p>{loadError}</p>
        <Link href="/host/venues">← Back to your venues</Link>
      </div>
    );
  if (!listing)
    return (
      <div className="panel">
        <p>Loading listing…</p>
      </div>
    );

  const header = (
    <div className="provider-head">
      <div>
        <Link href="/host/venues">← Back to your venues</Link>
        <h1>Edit venue</h1>
        <p className="muted">
          Status:{" "}
          <span className={`status-badge status-${listing.status.toLowerCase()}`}>
            {STATUS_LABELS[listing.status]}
          </span>
        </p>
      </div>
      {listing.status !== "ARCHIVED" && (
        <ArchiveButton
          listing={listing}
          onArchived={() => router.push("/host/venues")}
          onError={setActionError}
        />
      )}
    </div>
  );

  if (listing.listingType !== "SHORT_TERM") {
    return (
      <>
        {header}
        <div className="panel">
          <p>Only short-term venues and stays can be edited here.</p>
        </div>
      </>
    );
  }
  if (listing.status === "ARCHIVED") {
    return (
      <>
        {header}
        <div className="panel">
          <p>This listing is archived and can no longer be edited.</p>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {notice && (
        <div className="form-banner success" role="status">
          {notice}
        </div>
      )}
      {actionError && (
        <div className="form-banner error" role="alert">
          {actionError}
        </div>
      )}
      {listing.status === "REJECTED" && (
        <div className="form-banner">
          This listing was rejected during review. Update it and submit it again.
        </div>
      )}
      <VenueForm
        key={listing.updatedAt}
        mode="edit"
        listing={listing}
        onSaved={(saved, message) => {
          setListing(saved);
          setNotice(message);
          setActionError(null);
        }}
      />
    </>
  );
}
