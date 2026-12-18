import Link from "next/link";
import { formatLocation, type Listing } from "../api";
import { CATEGORY_LABELS, formatMoney, priceSuffix } from "../listing-format";
import { ListingCover } from "./listing-cover";
import { FavouriteButton } from "../../favourites/components/favourite-button";

/**
 * Shared listing card for /listings, /dashboard and /favourites. The heart sits beside the link,
 * not inside it, because a button nested in a link is invalid HTML and unreliable for keyboards.
 */
export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <div className="card-shell">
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
      <FavouriteButton listing={listing} />
    </div>
  );
}
