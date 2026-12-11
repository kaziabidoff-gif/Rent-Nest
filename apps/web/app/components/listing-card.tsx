import Link from "next/link";
import { formatLocation, type Listing } from "../../lib/api";
import { CATEGORY_LABELS, formatMoney, priceSuffix } from "../../lib/listing-format";
import { ListingCover } from "../../components/listings/listing-cover";

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link className="card" href={`/listings/${listing.id}`}>
      <ListingCover media={listing.media} title={listing.title} label={listing.shortTermDetails ? CATEGORY_LABELS[listing.shortTermDetails.category] : listing.propertyType.replaceAll("_", " ")} />
      <div className="card-body">
        <h3>{listing.title}</h3>
        <p>{formatLocation(listing)}</p>
        <p className="price">
          {formatMoney(listing.price)} <span className="muted">{priceSuffix(listing)}</span>
        </p>
      </div>
    </Link>
  );
}
