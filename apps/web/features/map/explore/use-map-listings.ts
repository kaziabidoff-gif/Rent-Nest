import L from "leaflet";
import { useCallback, useState } from "react";
import { type Listing } from "@/features/listings/listings.types";
import { getMapListings } from "../map.api";

/** The listings shown on the map and in the side list, optionally limited to the visible area. */
export function useMapListings(filters: string) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(
    async (nextBounds?: L.LatLngBounds) => {
      setLoading(true);
      setError(false);
      try {
        const query = new URLSearchParams(filters);
        if (nextBounds) {
          query.set("north", String(nextBounds.getNorth()));
          query.set("south", String(nextBounds.getSouth()));
          query.set("east", String(nextBounds.getEast()));
          query.set("west", String(nextBounds.getWest()));
        }
        setListings(await getMapListings(`?${query}`));
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [filters],
  );

  return { listings, setListings, loading, setLoading, error, setError, load };
}
