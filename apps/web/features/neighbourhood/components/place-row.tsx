import {
  formatDistance,
  formatWalk,
  placeName,
  secondaryName,
  type InsightPlace,
  type Locale,
} from "../neighbourhood.api";

export function PlaceRow({ place, locale = "en" }: { place: InsightPlace; locale?: Locale }) {
  const secondary = secondaryName(place, locale);
  return (
    <li className="place-row">
      <div>
        <strong>{placeName(place, locale)}</strong>
        {secondary && <span className="place-secondary"> · {secondary}</span>}
        <span className="muted place-sub">
          {place.subtypeLabel}
          {place.address ? ` · ${place.address}` : ""}
        </span>
      </div>
      <span className="place-distance">
        {formatDistance(place.distanceMeters)} · {formatWalk(place.walkingMinutes)}
      </span>
    </li>
  );
}
