import Link from "next/link";
import { coverImageUrl, getListing, type Listing } from "../../../lib/api";
import {
  CATEGORY_LABELS,
  chargeSuffix,
  durationRange,
  formatMinutes,
  formatMoney,
  priceSuffix,
} from "../../../lib/listing-format";
import "./listing-detail.css";

function Gallery({ listing }: { listing: Listing }) {
  // Cover = the primary image (else the first image); the other images follow it.
  const coverUrl = coverImageUrl(listing.media);
  const cover = listing.media.find((media) => media.mediaType === "IMAGE" && media.fileUrl === coverUrl);
  const rest = listing.media.filter((media) => media.mediaType === "IMAGE" && media.fileUrl && media !== cover);
  if (!cover) {
    return (
      <div className="detail-hero">
        <div>
          <div className="eyebrow">{eyebrowFor(listing)}</div>
          <h1>{listing.title}</h1>
          <p>{listing.area ? `${listing.area}, ` : ""}{listing.city}</p>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="detail-title">
        <div className="eyebrow">{eyebrowFor(listing)}</div>
        <h1>{listing.title}</h1>
        <p className="muted">{listing.area ? `${listing.area}, ` : ""}{listing.city}</p>
      </div>
      <div className={`gallery${rest.length === 0 ? " single" : ""}`}>
        {/* Media URLs come from provider uploads on arbitrary hosts, so a plain img is used instead of next/image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="gallery-cover" src={cover.fileUrl ?? ""} alt={`${listing.title} — photo 1`} />
        {rest.slice(0, 4).map((media, index) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={media.id} src={media.fileUrl ?? ""} alt={`${listing.title} — photo ${index + 2}`} loading="lazy" />
        ))}
      </div>
    </>
  );
}

function eyebrowFor(listing: Listing): string {
  if (listing.shortTermDetails) return CATEGORY_LABELS[listing.shortTermDetails.category];
  return listing.listingType.replace("_", " ");
}

function ShortTermFacts({ listing }: { listing: Listing }) {
  const details = listing.shortTermDetails;
  if (!details) return null;
  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <h2>Good to know</h2>
      <dl className="fact-grid">
        <div><dt>Capacity</dt><dd>Up to {details.capacity} {details.capacity === 1 ? "person" : "people"}</dd></div>
        <div><dt>Booking length</dt><dd>{durationRange(details.durationUnit, details.minimumDuration, details.maximumDuration)}</dd></div>
        {details.pricingUnit === "SESSION" && details.sessionDurationMinutes && (
          <div><dt>Session length</dt><dd>{formatMinutes(details.sessionDurationMinutes)}</dd></div>
        )}
        {details.checkInTime && <div><dt>Check-in / start</dt><dd>{details.checkInTime}</dd></div>}
        {details.checkOutTime && <div><dt>Check-out / end</dt><dd>{details.checkOutTime}</dd></div>}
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
    return <main className="detail"><div className="panel"><h1>This listing is temporarily unavailable</h1><p className="muted">Please try again in a moment.</p><Link href="/listings">Back to listings</Link></div></main>;
  }
  if (!listing) return <main className="detail"><div className="panel"><h1>Listing not found</h1><Link href="/listings">Back to listings</Link></div></main>;

  const details = listing.shortTermDetails;
  const isShortTerm = listing.listingType === "SHORT_TERM";

  return (
    <main className="detail">
      <Link href="/listings">← Back to listings</Link>
      <Gallery listing={listing} />
      <div className="detail-content">
        <section>
          <div className="panel">
            <h2>About this space</h2>
            <p className="preserve-lines">{listing.description}</p>
            <p className="muted">{listing.address}</p>
          </div>
          <ShortTermFacts listing={listing} />
          <div className="panel" style={{ marginTop: 20 }}>
            <h2>{isShortTerm ? "Facilities" : "What it offers"}</h2>
            {listing.amenities.length ? (
              <ul className="chip-list">{listing.amenities.map((amenity) => <li key={amenity.id}>{amenity.name}</li>)}</ul>
            ) : (
              <p className="muted">Details from the provider are coming soon.</p>
            )}
          </div>
          {details && details.rules.length > 0 && (
            <div className="panel" style={{ marginTop: 20 }}>
              <h2>House rules</h2>
              <ul className="rule-list">{details.rules.map((rule, index) => <li key={index}>{rule}</li>)}</ul>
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
          <div className="eyebrow">Starting from</div>
          <h2>{formatMoney(listing.price)} <span className="muted">{priceSuffix(listing)}</span></h2>
          {isShortTerm && listing.extraCharges.length > 0 && (
            <div className="extra-charges">
              <h3>Extra charges</h3>
              <ul>
                {listing.extraCharges.map((charge) => (
                  <li key={charge.id}>
                    <span>{charge.name}{charge.isMandatory ? <em className="mandatory"> · required</em> : <em className="muted"> · optional</em>}</span>
                    <strong>{formatMoney(charge.amount)} {chargeSuffix(charge.chargeType)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="muted">Prices and availability are confirmed by the provider.</p>
          {isShortTerm ? (
            <p className="muted"><strong>Online booking is coming soon.</strong></p>
          ) : (
            <Link className="button" href="/sign-in">Sign in to enquire</Link>
          )}
        </aside>
      </div>
    </main>
  );
}
