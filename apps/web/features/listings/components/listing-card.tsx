import Link from "next/link";
import { Icon } from "@/shared/ui/icons/icon";
import { formatLocation } from "../listing-format";
import { type Listing } from "../listings.types";
import {
  CATEGORY_LABELS,
  EXPERIENCE_CATEGORY_LABELS,
  formatMoney,
  priceSuffix,
} from "../listing-format";
import { FavouriteButton } from "@/features/favourites/components/favourite-button";
import { ListingCardFacts } from "./listing-card-facts";
import { ListingCover } from "./listing-cover";

/**
 * Shared listing card for /listings, /dashboard and /favourites. The heart sits beside the link,
 * not inside it, because a button nested in a link is invalid HTML and unreliable for keyboards.
 */
export function ListingCard({ listing }: { listing: Listing }) {
  const isHome = !listing.shortTermDetails && !listing.experienceDetails;
  const label = listing.shortTermDetails
    ? CATEGORY_LABELS[listing.shortTermDetails.category]
    : listing.experienceDetails
      ? EXPERIENCE_CATEGORY_LABELS[listing.experienceDetails.category]
      : listing.propertyType.replaceAll("_", " ");
  return (
    <div className="card-shell">
      <Link className="card" href={`/listings/${listing.id}`}>
        <ListingCover
          media={listing.media}
          title={listing.title}
          icon={isHome ? "home" : "spark"}
          label={label}
        />
        <div className="card-body">
          <h3>{listing.title}</h3>
          <p className="card-place">
            <Icon name="pin" size={15} />
            <span>{formatLocation(listing)}</span>
          </p>
          <ListingCardFacts listing={listing} />
          <p className="price">
            {formatMoney(listing.price)} <span className="muted">{priceSuffix(listing)}</span>
          </p>
        </div>
      </Link>
      <FavouriteButton listing={listing} />
    </div>
  );
}
