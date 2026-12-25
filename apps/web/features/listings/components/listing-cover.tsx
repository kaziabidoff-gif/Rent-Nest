import { Icon, type IconName } from "@/shared/ui/icons/icon";
import { coverImageUrl } from "../listing-format";
import { type ListingMediaItem } from "../listings.types";
import "@/features/media/components/media.css";

/** Card header that shows the listing's cover photo, falling back to a painted gradient, with a type chip. */
export function ListingCover({
  media,
  label,
  title,
  icon,
}: {
  media: ListingMediaItem[] | undefined;
  label: string;
  title: string;
  icon?: IconName;
}) {
  const cover = coverImageUrl(media);
  return (
    <div className="card-image listing-cover">
      {cover ? (
        <img src={cover} alt={`Cover photo of ${title}`} loading="lazy" />
      ) : (
        icon && <Icon name={icon} size={56} className="cover-fallback-icon" />
      )}
      <span className="card-type-chip">
        {icon && <Icon name={icon} size={14} />}
        {label}
      </span>
    </div>
  );
}
