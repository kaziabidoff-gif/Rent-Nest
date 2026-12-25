"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { WeeklyHoursEditor } from "@/features/availability/components/weekly-hours-editor";
import { useHostListings } from "@/features/host/components/host-listings";
import { StatusBadge } from "@/features/listings/components/listing-row";
import { getProviderListing } from "@/features/venues/venues.api";
import { updateExperience } from "../experiences.api";
import { type Listing } from "@/features/listings/listings.types";
import { formatMinutes } from "@/features/listings/listing-format";
import { ArchiveButton } from "@/features/venues/components/archive-button";
import { ExperienceForm } from "./experience-form";

/** One of the host's own experiences: its weekly times and its details. */
export function ExperienceEditor({
  listingId,
  justSaved,
}: {
  listingId: string;
  justSaved: boolean;
}) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const router = useRouter();
  const { retry: refreshListings } = useHostListings();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    justSaved ? "Saved. Now set the times it runs each week." : null,
  );
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    void (async () => {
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
            error instanceof ApiError ? error.message : "This experience could not be loaded.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken, listingId]);

  if (loadError || (listing && !listing.experienceDetails))
    return (
      <div className="panel">
        <h1>Experience unavailable</h1>
        <p>{loadError ?? "This listing is not an experience."}</p>
        <Link href="/host/experiences">← Back to your experiences</Link>
      </div>
    );
  if (!listing?.experienceDetails)
    return (
      <div className="panel" role="status">
        <p>Loading experience…</p>
      </div>
    );

  const archived = listing.status === "ARCHIVED";
  return (
    <>
      <div className="provider-head">
        <div>
          <Link href="/host/experiences">← Back to your experiences</Link>
          <h1>{listing.title}</h1>
          <StatusBadge status={listing.status} />
        </div>
        {!archived && (
          <ArchiveButton
            listing={listing}
            update={updateExperience}
            onArchived={() => {
              refreshListings();
              router.push("/host/experiences");
            }}
            onError={setActionError}
          />
        )}
      </div>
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
      {archived ? (
        <div className="panel">
          <p>This experience is archived and can no longer be edited.</p>
        </div>
      ) : (
        <>
          <section className="panel" style={{ marginBottom: 18 }}>
            <p className="hint">
              Each session lasts {formatMinutes(listing.experienceDetails.durationMinutes)}.
              Sessions run back to back inside the hours you open, and repeat every week. For one
              session at 4 pm, open from 4 pm until it ends.
            </p>
            <WeeklyHoursEditor listingId={listing.id} onSaved={() => setNotice(null)} />
          </section>
          <ExperienceForm
            key={listing.updatedAt}
            listing={listing}
            onSaved={(saved, message) => {
              setListing(saved);
              refreshListings();
              setNotice(message);
              setActionError(null);
              window.scrollTo({ top: 0 });
            }}
          />
        </>
      )}
    </>
  );
}
