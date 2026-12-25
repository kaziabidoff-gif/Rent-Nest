import Link from "next/link";
import type { RefCallback } from "react";
import { coverImageUrl, formatLocation } from "@/features/listings/listing-format";
import { type Listing } from "@/features/listings/listings.types";

/** One row of the side list. On a phone it opens the listing; on a computer it selects it on the map. */
export function MapResultCard({
  listing,
  selected,
  cardRef,
  onSelect,
}: {
  listing: Listing;
  selected: boolean;
  cardRef: RefCallback<HTMLAnchorElement>;
  onSelect: () => void;
}) {
  const cover = coverImageUrl(listing.media);

  return (
    <Link
      ref={cardRef}
      className={`map-card ${selected ? "active" : ""}`}
      href={`/listings/${listing.id}`}
      onClick={(event) => {
        if (window.innerWidth < 751) return;
        event.preventDefault();
        onSelect();
      }}
    >
      {cover && <img className="map-card-thumb" src={cover} alt="" loading="lazy" />}
      <div style={{ flex: 1 }}>
        <strong>{listing.title}</strong>
        <span>{formatLocation(listing)}</span>
      </div>
      <b>৳{listing.price}</b>
    </Link>
  );
}
