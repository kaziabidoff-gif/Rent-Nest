import { useEffect } from "react";
import { getListing } from "@/features/listings/listings.api";
import { type Listing } from "@/features/listings/listings.types";
import { getMapListings } from "../map.api";
import { hasCoordinates, type FlyTarget } from "./map-search-parts";

type Start = {
  filters: string;
  setListings: (update: Listing[] | ((current: Listing[]) => Listing[])) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: boolean) => void;
  onOpenListing: (id: string) => void;
  onFocus: (target: FlyTarget) => void;
  flyAndSearch: (center: [number, number], zoom: number) => void;
};

/**
 * The first load, and where the map starts: a listing from the link, a position from the link,
 * or else the visitor's own position. Every function passed in must keep the same identity.
 */
export function useMapStart({
  filters,
  setListings,
  setLoading,
  setError,
  onOpenListing,
  onFocus,
  flyAndSearch,
}: Start) {
  useEffect(() => {
    // Initial load sets state only from async callbacks (loading already starts as true).
    const params = new URLSearchParams(window.location.search);
    const deepLinkId = params.get("listing");
    const urlLat =
      Number.isFinite(Number(params.get("lat"))) && params.has("lat")
        ? Number(params.get("lat"))
        : null;
    const urlLng =
      Number.isFinite(Number(params.get("lng"))) && params.has("lng")
        ? Number(params.get("lng"))
        : null;
    getMapListings(filters)
      .then(setListings)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
    if (deepLinkId) {
      // ?listing=<id>: select that listing, fly to it and open its 1 km area.
      getListing(deepLinkId)
        .then((found) => {
          if (!found) return;
          setListings((current) =>
            current.some((item) => item.id === found.id) ? current : [found, ...current],
          );
          onOpenListing(found.id);
          if (hasCoordinates(found))
            onFocus({
              center: [Number(found.publicLatitude), Number(found.publicLongitude)],
              zoom: 15,
            });
        })
        .catch(() => undefined);
    } else if (urlLat !== null && urlLng !== null) {
      // ?lat=…&lng=… (from "Open full map" on a dashboard): start at that position.
      setTimeout(() => flyAndSearch([urlLat, urlLng], 14), 0);
    } else {
      navigator.geolocation?.getCurrentPosition(
        (position) => flyAndSearch([position.coords.latitude, position.coords.longitude], 13),
        () => undefined,
        { timeout: 5000 },
      );
    }
  }, [filters, flyAndSearch, setListings, setLoading, setError, onOpenListing, onFocus]);
}
