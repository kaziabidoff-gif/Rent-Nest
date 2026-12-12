import { coverImageUrl, type ListingMedia } from "../../lib/api";
import "./listing-photo.css";

/**
 * Card header: the listing's cover photo (primary image, else the first image). With no photo it
 * falls back to the existing green gradient with the category/type label.
 */
export function ListingPhoto({ media, title, label }: { media: ListingMedia[] | undefined; title: string; label: string }) {
  const cover = coverImageUrl(media);
  return (
    <div className={`card-image listing-photo${cover ? " has-photo" : ""}`}>
      {/* Provider and demo photos are on external hosts, so a plain img is used instead of next/image. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover && <img src={cover} alt={`Cover photo of ${title}`} loading="lazy" />}
      <span>{label}</span>
    </div>
  );
}
