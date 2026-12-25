"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { Dialog } from "@/shared/ui/dialog/dialog";
import type { Listing } from "../listings/listings.types";
import { ListingGallery } from "../media/components/listing-gallery";

const ListingMiniMap = dynamic(() => import("./listing-mini-map"), {
  ssr: false,
  loading: () => <div className="listing-mini-map" />,
});

export function ListingMap({ listing }: { listing: Listing }) {
  const { publicLatitude: lat, publicLongitude: lng } = listing;
  if (lat === null || lng === null) return null;
  return (
    <div className="listing-map-box">
      <ListingMiniMap lat={lat} lng={lng} />
      <span>{listing.area ?? listing.city}</span>
    </div>
  );
}

/**
 * A phone swipes through every photo and video. A computer shows the cover, the second picture and the
 * map; the rest open in a box.
 */
export function ListingMedia({ listing }: { listing: Listing }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const items = listing.media
    .filter((item) => item.fileUrl)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.displayOrder - b.displayOrder);
  const [cover, second] = items;
  const hasMore = items.length > 2 || items.some((item) => item.mediaType === "VIDEO");

  return (
    <div className="listing-media">
      {items.length > 0 && (
        <div className="listing-photos">
          {items.map((item, index) =>
            item.mediaType === "VIDEO" ? (
              <video key={item.id} src={item.fileUrl!} controls playsInline preload="metadata" />
            ) : (
              <img
                key={item.id}
                src={item.fileUrl!}
                alt={index === 0 ? listing.title : ""}
                loading={index === 0 ? "eager" : "lazy"}
              />
            ),
          )}
        </div>
      )}
      <div className="listing-mosaic">
        {cover &&
          (cover.mediaType === "VIDEO" ? (
            <video className="listing-cover" src={cover.fileUrl!} controls preload="metadata" />
          ) : (
            <img className="listing-cover" src={cover.fileUrl!} alt={listing.title} />
          ))}
        <div className="listing-side">
          {second && second.mediaType === "IMAGE" && <img src={second.fileUrl!} alt="" />}
          <ListingMap listing={listing} />
        </div>
        {hasMore && (
          <button type="button" className="listing-all-photos" onClick={() => setOpen(true)}>
            {t("page.photos")}
          </button>
        )}
      </div>
      {open && (
        <Dialog
          className="listing-photo-dialog"
          title={listing.title}
          closeLabel={t("page.close")}
          onClose={() => setOpen(false)}
        >
          <ListingGallery media={listing.media} title={listing.title} />
        </Dialog>
      )}
    </div>
  );
}
