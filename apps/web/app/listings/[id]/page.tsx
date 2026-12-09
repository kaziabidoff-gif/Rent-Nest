import Link from "next/link";
import { formatLocation, getListing, priceUnit } from "../../../lib/api";
import { ListingGallery } from "../../../components/listings/listing-gallery";

export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListing(id);

  if (!listing) {
    return (
      <main className="detail">
        <div className="panel">
          <h1>Listing not found</h1>
          <Link href="/listings">Back to listings</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="detail">
      <Link href="/listings">← Back to listings</Link>
      <div className="detail-hero">
        <div>
          <div className="eyebrow">{listing.listingType.replace("_", " ")}</div>
          <h1>{listing.title}</h1>
          <p>{formatLocation(listing)}</p>
        </div>
      </div>
      {listing.media.length > 0 && <ListingGallery media={listing.media} title={listing.title} />}
      <div className="detail-content">
        <section>
          <div className="panel">
            <h2>About this space</h2>
            <p>{listing.description}</p>
          </div>
          <div className="panel" style={{ marginTop: 20 }}>
            <h2>What it offers</h2>
            <p>{listing.amenities.length ? listing.amenities.map((amenity) => amenity.name).join(" · ") : "Details from the provider are coming soon."}</p>
          </div>
        </section>
        <aside className="panel">
          <div className="eyebrow">Starting from</div>
          <h2>
            ৳{listing.price} <span className="muted">{priceUnit(listing)}</span>
          </h2>
          <p className="muted">Prices and availability are confirmed by the provider.</p>
          <Link className="button" href="/sign-in">Sign in to enquire</Link>
        </aside>
      </div>
    </main>
  );
}
