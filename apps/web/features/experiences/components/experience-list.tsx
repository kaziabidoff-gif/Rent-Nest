"use client";
import Link from "next/link";
import { useState } from "react";
import { useHostListings } from "@/features/host/components/host-listings";
import { ListingRow } from "@/features/listings/components/listing-row";
import { updateExperience } from "@/features/listings/listings.api";
import {
  EXPERIENCE_CATEGORY_LABELS,
  formatMinutes,
  formatMoney,
  priceSuffix,
} from "@/features/listings/listing-format";
import { ArchiveButton } from "@/features/venues/components/archive-button";
import { ErrorState, Skeleton } from "@/shared/ui/states";

export function ExperienceList() {
  const { listings, status, retry } = useHostListings();
  const [error, setError] = useState<string | null>(null);
  const experiences = listings.filter((listing) => listing.experienceDetails);

  return (
    <>
      <div className="provider-head">
        <div>
          <h1>Your experiences</h1>
          <p className="muted">
            Lead something only you can: a food walk, a craft class, a boat trip. An admin checks
            each one before it goes live.
          </p>
        </div>
        <div className="form-actions">
          <Link className="button secondary" href="/host/experiences/guests">
            Who is coming
          </Link>
          <Link className="button" href="/host/experiences/new">
            + New experience
          </Link>
        </div>
      </div>
      {error && (
        <div className="form-banner error" role="alert">
          {error}
        </div>
      )}
      {status === "loading" && <Skeleton height={120} />}
      {status === "error" && <ErrorState onRetry={retry} />}
      {status === "ready" && experiences.length === 0 && (
        <div className="panel">
          <h2>No experiences yet</h2>
          <p className="muted">
            Describe what you would show a guest, set your price per person and choose when it runs.
          </p>
          <Link className="button" href="/host/experiences/new">
            Create your first experience
          </Link>
        </div>
      )}
      {experiences.length > 0 && (
        <ul className="venue-list">
          {experiences.map((listing) => {
            const details = listing.experienceDetails!;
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
                    {!archived && (
                      <Link href={`/host/experiences/${listing.id}/edit`}>Edit and set times</Link>
                    )}
                    {!archived && (
                      <ArchiveButton
                        listing={listing}
                        update={updateExperience}
                        onArchived={retry}
                        onError={setError}
                      />
                    )}
                  </>
                }
              >
                <p className="muted">
                  {EXPERIENCE_CATEGORY_LABELS[details.category]} · {listing.area}, {listing.city}
                </p>
                <p>
                  <strong>{formatMoney(listing.price)}</strong> {priceSuffix(listing)} ·{" "}
                  {formatMinutes(details.durationMinutes)} · up to {details.maxGuests} guests
                </p>
              </ListingRow>
            );
          })}
        </ul>
      )}
    </>
  );
}
