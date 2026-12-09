import { coverImageUrl, type ListingMediaItem } from "../../lib/api";
import "./media.css";

/** Card header that shows the listing's cover photo, falling back to the existing gradient + label. */
export function ListingCover({ media, label, title }: { media: ListingMediaItem[] | undefined; label: string; title: string }) {
  const cover = coverImageUrl(media);
  return (
    <div className="card-image listing-cover">
      {cover && <img src={cover} alt={`Cover photo of ${title}`} loading="lazy" />}
      <span>{label}</span>
    </div>
  );
}
