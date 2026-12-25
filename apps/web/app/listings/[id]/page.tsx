import { AgreementLink } from "../../../features/agreements/agreement-link";
import { Suspense } from "react";
import Link from "next/link";
import { formatLocation, getListing, type Listing } from "../../../features/listings/api";
import { ListingGallery } from "../../../features/listings/components/listing-gallery";
import { BookingPanel } from "../../../features/availability/components/booking-panel";
import { SeatBooking } from "../../../features/experiences/components/seat-booking";
import { ExperienceDetailsView } from "../../../features/experiences/components/experience-details-view";
import { InquiryActions } from "../../../features/inquiries/components/inquiry-actions";
import { VisitRequest } from "../../../features/visits/components/visit-request";
import { ReviewsSection } from "../../../features/reviews/components/reviews-section";
import { FavouriteButton } from "../../../features/favourites/components/favourite-button";
import {
  CATEGORY_LABELS,
  EXPERIENCE_CATEGORY_LABELS,
  chargeSuffix,
  durationRange,
  formatMinutes,
  formatMoney,
  priceSuffix,
} from "../../../features/listings/listing-format";
import {
  NeighbourhoodCard,
  NeighbourhoodSkeleton,
} from "../../../features/neighbourhood/components/neighbourhood-card";
import "../../../features/listings/listing-detail.css";

/** Title block plus the shared photo/video gallery (which opens on the provider-chosen cover). */
function Header({ listing }: { listing: Listing }) {
  return (
    <>
      <div className="detail-hero">
        <div>
          <div className="eyebrow">{eyebrowFor(listing)}</div>
          <h1>{listing.title}</h1>
          <p>{formatLocation(listing)}</p>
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

function ShortTermFacts({ listing }: { listing: Listing }) {
  const details = listing.shortTermDetails;
  if (!details) return null;
  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <h2>Good to know</h2>
      <dl className="fact-grid">
        <div>
          <dt>Capacity</dt>
          <dd>
            Up to {details.capacity} {details.capacity === 1 ? "person" : "people"}
          </dd>
        </div>
        {details.pricingUnit === "SESSION" && details.sessionDurationMinutes ? (
          <div>
            <dt>Session length</dt>
            <dd>{formatMinutes(details.sessionDurationMinutes)}</dd>
          </div>
        ) : (
          <div>
            <dt>Booking length</dt>
            <dd>
              {durationRange(
                details.durationUnit,
                details.minimumDuration,
                details.maximumDuration,
              )}
            </dd>
          </div>
        )}
        {details.checkInTime && (
          <div>
            <dt>Check-in / start</dt>
            <dd>{details.checkInTime}</dd>
          </div>
        )}
        {details.checkOutTime && (
          <div>
            <dt>Check-out / end</dt>
            <dd>{details.checkOutTime}</dd>
          </div>
        )}
      </dl>
    </div>
  );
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
            {!experience && <p className="muted">{listing.address}</p>}
          </div>
          <ShortTermFacts listing={listing} />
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
                <p className="muted">Details from the provider are coming soon.</p>
              )}
            </div>
          )}
          <Suspense fallback={<NeighbourhoodSkeleton />}>
            <NeighbourhoodCard listingId={listing.id} />
          </Suspense>
          {details && details.rules.length > 0 && (
            <div className="panel" style={{ marginTop: 20 }}>
              <h2>House rules</h2>
              <ul className="rule-list">
                {details.rules.map((rule, index) => (
                  <li key={index}>{rule}</li>
                ))}
              </ul>
            </div>
          )}
          {details?.cancellationPolicy && (
            <div className="panel" style={{ marginTop: 20 }}>
              <h2>Cancellation policy</h2>
              <p className="preserve-lines">{details.cancellationPolicy}</p>
            </div>
          )}
        </section>
        <aside className="panel">
          <div className="eyebrow">{experience ? "Price" : "Starting from"}</div>
          <h2>
            {formatMoney(listing.price)} <span className="muted">{priceSuffix(listing)}</span>
          </h2>
          <FavouriteButton listing={listing} variant="labelled" />
          {isShortTerm && listing.extraCharges.length > 0 && (
            <div className="extra-charges">
              <h3>Extra charges</h3>
              <ul>
                {listing.extraCharges.map((charge) => (
                  <li key={charge.id}>
                    <span>
                      {charge.name}
                      {charge.isMandatory ? (
                        <em className="mandatory"> · required</em>
                      ) : (
                        <em className="muted"> · optional</em>
                      )}
                    </span>
                    <strong>
                      {formatMoney(charge.amount)} {chargeSuffix(charge.chargeType)}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
                optionalExtras,
              }}
            />
          ) : (
            <>
              <h3>Send an inquiry</h3>
              <InquiryActions listingId={listing.id} />
              <div className="eyebrow" style={{ marginTop: 20 }}>
                Property visit
              </div>
              <h3>Arrange a viewing</h3>
              <VisitRequest listingId={listing.id} />
              <AgreementLink listingId={listing.id} />
            </>
          )}
        </aside>
      </div>
      <ReviewsSection listingId={listing.id} listingTitle={listing.title} />
    </main>
  );
}
