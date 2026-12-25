"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import { FavouriteButton } from "../favourites/components/favourite-button";
import { coverImageUrl } from "../listings/listing-format";
import { type Listing } from "../listings/listings.types";
import { kindOf, type Kind } from "./explore-items";
import { chipLabel, priceLabel } from "./explore-labels";

export const KIND_ICONS: Record<Kind, SymbolName> = {
  experience: "experience",
  stay: "stay",
  rent: "rent",
};

export function ExploreCover({ listing, iconSize = 34 }: { listing: Listing; iconSize?: number }) {
  const cover = coverImageUrl(listing.media);
  return (
    <span className={`explore-cover kind-${kindOf(listing)}`}>
      {cover ? (
        <img src={cover} alt="" loading="lazy" />
      ) : (
        <SymbolIcon name={KIND_ICONS[kindOf(listing)]} size={iconSize} />
      )}
    </span>
  );
}

/**
 * The bordered card with its chip, heart, place and rating. The heart sits beside the link, not
 * inside it, because a button nested in a link is invalid HTML and unreliable for keyboards.
 */
export function ExploreCard({
  listing,
  line,
  selected,
}: {
  listing: Listing;
  /** The line under the title: the area and distance, or the journey time. */
  line: string;
  selected: boolean;
}) {
  const { t, lang } = useT();
  const price = priceLabel(listing, t, lang);
  return (
    <article className={`explore-card${selected ? " is-selected" : ""}`} id={`card-${listing.id}`}>
      <Link href={`/listings/${listing.id}`}>
        <span className="explore-card-picture">
          <ExploreCover listing={listing} />
          <span className={`explore-card-chip kind-${kindOf(listing)}`}>
            <SymbolIcon name={KIND_ICONS[kindOf(listing)]} size={16} />
            {chipLabel(listing, t, lang)}
          </span>
        </span>
        <span className="explore-card-text">
          <span className="explore-card-title">{listing.title}</span>
          <span className="explore-card-place">
            <SymbolIcon name="pin" size={16} />
            <span>{line}</span>
          </span>
          <span className="explore-card-foot">
            <span>
              <b>{price.amount}</b> <small>{price.suffix}</small>
            </span>
            {listing.rating && (
              <span className="explore-card-rating">
                <SymbolIcon name="star" size={16} />
                {listing.rating.average.toFixed(1)}
                <span className="sr-only">{t("explore.reviews", { n: listing.rating.count })}</span>
              </span>
            )}
          </span>
        </span>
      </Link>
      <FavouriteButton listing={listing} />
    </article>
  );
}

/** The phone's plain tiles: getaways, stays and venues, and homes to rent. */
export function ExploreTile({
  listing,
  shape,
  line,
  selected,
}: {
  listing: Listing;
  shape: "away" | "stay" | "home";
  line: string;
  selected: boolean;
}) {
  const { t, lang } = useT();
  const price = priceLabel(listing, t, lang);
  return (
    <article
      className={`explore-tile is-${shape}${selected ? " is-selected" : ""}`}
      id={`card-${listing.id}`}
    >
      <Link href={`/listings/${listing.id}`}>
        <ExploreCover listing={listing} />
        <span className="explore-tile-text">
          <span className="explore-tile-title">{listing.title}</span>
          <span className="explore-tile-line">{line}</span>
          {shape !== "away" && (
            <span className="explore-tile-price">
              <b>{price.amount}</b> {price.per}
            </span>
          )}
        </span>
        {shape === "away" && <b className="explore-tile-amount">{price.amount}</b>}
      </Link>
    </article>
  );
}
