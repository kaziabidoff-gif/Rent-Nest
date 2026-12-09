import Link from "next/link";
import { formatLocation, priceUnit, type Listing } from "../../lib/api";
import { ListingCover } from "../../components/listings/listing-cover";

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link className="card" href={`/listings/${listing.id}`}>
      <ListingCover media={listing.media} title={listing.title} label={listing.propertyType.replaceAll("_", " ")} />
      <div className="card-body">
        <h3>{listing.title}</h3>
        <p>{formatLocation(listing)}</p>
        <p className="price">
          ৳{listing.price} <span className="muted">{priceUnit(listing)}</span>
        </p>
      </div>
    </Link>
  );
}
