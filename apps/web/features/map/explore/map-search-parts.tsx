import { useEffect } from "react";
import L from "leaflet";
import { useMap, useMapEvents } from "react-leaflet";
import { type Listing } from "@/features/listings/listings.types";

/** Small map helpers for the explore page: viewport reporting, fly-to and coordinate guard. */
export const LOCATION_SEARCH_DEBOUNCE_MS = 400;
export const LOCATION_SEARCH_MIN_LENGTH = 3;

export type FlyTarget = { center: [number, number]; zoom: number };

export function Viewport({
  onChange,
}: {
  onChange: (bounds: L.LatLngBounds, zoom: number) => void;
}) {
  const map = useMap();
  useMapEvents({ moveend: (event) => onChange(event.target.getBounds(), event.target.getZoom()) });
  // Report the starting view too, so nearby places can load without the user moving the map first.
  useEffect(() => onChange(map.getBounds(), map.getZoom()), [map, onChange]);
  return null;
}

/** Moves the map to the latest requested target (selected listing, chosen location, or device position). */
export function FlyTo({ target }: { target: FlyTarget | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target.center, Math.max(map.getZoom(), target.zoom), { duration: 0.35 });
  }, [target, map]);
  return null;
}

export function hasCoordinates(
  listing: Listing,
): listing is Listing & { publicLatitude: number; publicLongitude: number } {
  return listing.publicLatitude !== null && listing.publicLongitude !== null;
}
