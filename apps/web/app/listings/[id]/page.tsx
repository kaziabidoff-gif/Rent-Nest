import { Suspense } from "react";
import { MessageHost } from "@/features/messages/components/message-host";
import Link from "next/link";
import { formatLocation } from "@/features/listings/listing-format";
import { getListing } from "@/features/listings/listings.api";
import { type Listing } from "@/features/listings/listings.types";
import { ListingGallery } from "@/features/media/components/listing-gallery";
import { BookingPanel } from "@/features/availability/components/booking-panel";
import { SeatBooking } from "@/features/experiences/components/seat-booking";
import { ExperienceDetailsView } from "@/features/experiences/components/experience-details-view";
import { ReviewsSection } from "@/features/reviews/components/reviews-section";
import { FavouriteButton } from "@/features/favourites/components/favourite-button";
import { StreetAddress } from "@/features/listings/components/street-address";
import { ReportListing } from "@/features/listings/components/report-listing";
import {
  CATEGORY_LABELS,
  EXPERIENCE_CATEGORY_LABELS,
  chargeSuffix,
  formatMoney,
  priceSuffix,
} from "@/features/listings/listing-format";
import {
  NeighbourhoodCard,
  NeighbourhoodSkeleton,
} from "@/features/neighbourhood/components/neighbourhood-card";
import { LongTermFactsPanel } from "@/features/long-term/components/long-term-facts-panel";
import { LongTermActions } from "@/features/long-term/components/long-term-actions";
import { ExtraChargeList } from "@/features/venues/components/extra-charge-list";
import { ShortTermFacts, ShortTermRules } from "@/features/venues/components/short-term-facts";
import "@/features/listings/listing-detail.css";

/** Title block plus the shared photo/video gallery (which opens on the provider-chosen cover). */
function Header({ listing }: { listing: Listing }) {
  return (
    <>
      <div className="detail-hero">
        <div>
          <div className="eyebrow">{eyebrowFor(listing)}</div>
          <h1>{listing.title}</h1>
          <p>{formatLocation(listing)}</p>
          {listing.hostIdChecked && (
            <p title="An admin has checked this host's ID">✓ Verified host</p>
          )}
        </div>
      </div>
      {listing.media.length > 0 && <ListingGallery media={listing.media} title={listing.title} />}
    </>
  );
}

function eyebrowFor(listing: Listing): string {
  if (listing.shortTermDetails) return CATEGORY_LABELS[listing.shortTermDetails.category];
  if (listing.experienceDetails)
    return `Experience · ${EXPERIENCE_CATEGORY_LABELS[listing.experienceDetails.category]}`;
  return listing.listingType.replace("_", " ");
}

export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let listing: Listing | null;
  try {
    listing = await getListing(id);
  } catch {
    return (
      <main className="detail">
        <div className="panel">
          <h1>This listing is temporarily unavailable</h1>
          <p className="muted">Please try again in a moment.</p>
          <Link href="/listings">Back to listings</Link>
        </div>
      </main>
    );
  }
  if (!listing)
    return (
      <main className="detail">
        <div className="panel">
          <h1>Listing not found</h1>
          <Link href="/listings">Back to listings</Link>
        </div>
      </main>
    );

  const details = listing.shortTermDetails;
  const experience = listing.experienceDetails;
  const isShortTerm = listing.listingType === "SHORT_TERM";
  const optionalExtras = listing.extraCharges
    .filter((charge) => !charge.isMandatory)
    .map((charge) => ({
      id: charge.id,
      name: charge.name,
      price: `${formatMoney(charge.amount)} ${chargeSuffix(charge.chargeType)}`.trim(),
    }));

  return (
    <main className="detail">
      <Link href="/listings">← Back to listings</Link>
      <Header listing={listing} />
      <div className="detail-content">
        <section>
          <div className="panel">
            <h2>{experience ? "About this experience" : "About this space"}</h2>
            <p className="preserve-lines">{listing.description}</p>
            {listing.listingType === "LONG_TERM" && <StreetAddress listingId={listing.id} />}
            {isShortTerm && <p className="muted">{listing.address}</p>}
          </div>
          {details && <ShortTermFacts details={details} />}
          {listing.longTermDetails && <LongTermFactsPanel details={listing.longTermDetails} />}
          {experience ? (
            <div className="panel" style={{ marginTop: 20 }}>
              <ExperienceDetailsView details={experience} />
            </div>
          ) : (
            <div className="panel" style={{ marginTop: 20 }}>
              <h2>{isShortTerm ? "Facilities" : "What it offers"}</h2>
              {listing.amenities.length ? (
                <ul className="chip-list">
                  {listing.amenities.map((amenity) => (
                    <li key={amenity.id}>{amenity.name}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted">The host has not added any yet.</p>
              )}
            </div>
          )}
          <Suspense fallback={<NeighbourhoodSkeleton />}>
            <NeighbourhoodCard listingId={listing.id} />
          </Suspense>
          {details && <ShortTermRules details={details} />}
        </section>
        <aside className="panel">
          <div className="eyebrow">{experience ? "Price" : "Starting from"}</div>
          <h2>
            {formatMoney(listing.price)} <span className="muted">{priceSuffix(listing)}</span>
          </h2>
          <FavouriteButton listing={listing} variant="labelled" />
          {isShortTerm && <ExtraChargeList charges={listing.extraCharges} />}
          {!experience && (
            <p className="muted">Prices and availability are confirmed by the provider.</p>
          )}
          {experience ? (
            <SeatBooking
              listing={{ id: listing.id, maxGuests: experience.maxGuests, optionalExtras }}
            />
          ) : isShortTerm && listing.shortTermDetails ? (
            <BookingPanel
              listing={{
                id: listing.id,
                capacity: listing.shortTermDetails.capacity,
                instantBooking: listing.shortTermDetails.instantBooking,
                optionalExtras,
              }}
            />
          ) : (
            <LongTermActions listingId={listing.id} />
          )}
          <MessageHost listingId={listing.id} listingType={listing.listingType} />
          <ReportListing listingId={listing.id} />
        </aside>
      </div>
      <ReviewsSection
        listingId={listing.id}
        listingTitle={listing.title}
        listingType={listing.listingType}
      />
    </main>
  );
}
