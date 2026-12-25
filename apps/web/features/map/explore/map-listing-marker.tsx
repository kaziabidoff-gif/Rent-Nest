import Link from "next/link";
import { Marker, Popup } from "react-leaflet";
import { coverImageUrl } from "@/features/listings/listing-format";
import { type Listing } from "@/features/listings/listings.types";
import { pinLabel, pricePinIcon } from "../components/price-pin";
import { NeighbourhoodSummary } from "./facilities/neighbourhood-summary";

/** A listing's price pin and the popup that opens from it. */
export function MapListingMarker({
  listing,
  selected,
  onClick,
}: {
  listing: Listing;
  selected: boolean;
  onClick: () => void;
}) {
  const cover = coverImageUrl(listing.media);

  return (
    <Marker
      position={[Number(listing.publicLatitude), Number(listing.publicLongitude)]}
      icon={pricePinIcon(listing, selected)}
      title={pinLabel(listing)}
      eventHandlers={{
        click: onClick,
      }}
    >
      <Popup>
        {cover && (
          <img className="map-popup-cover" src={cover} alt={`Cover photo of ${listing.title}`} />
        )}
        <strong>{listing.title}</strong>
        <br />৳{listing.price}
        <br />
        <NeighbourhoodSummary listingId={listing.id} />
        <br />
        <Link href={`/listings/${listing.id}`}>View listing</Link>
      </Popup>
    </Marker>
  );
}
