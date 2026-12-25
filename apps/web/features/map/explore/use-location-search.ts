import { useEffect, useState } from "react";
import { searchLocations, type LocationResult } from "../map.api";
import { LOCATION_SEARCH_DEBOUNCE_MS, LOCATION_SEARCH_MIN_LENGTH } from "./map-search-parts";

/** The place search box: what was typed, the matches, and any message about them. */
export function useLocationSearch() {
  const [location, setLocation] = useState("");
  // Text the user typed; kept separate from `location` so picking a result does not trigger another lookup.
  const [lookupQuery, setLookupQuery] = useState("");
  const [locationResults, setLocationResults] = useState<LocationResult[]>([]);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Debounced, abortable location lookup so typing does not flood the geocoding provider.
  useEffect(() => {
    const query = lookupQuery.trim();
    if (query.length < LOCATION_SEARCH_MIN_LENGTH) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchLocations(query, controller.signal)
        .then((results) => {
          setLocationResults(results);
          setLocationNotice(results.length ? null : "No matching places found.");
        })
        .catch((searchError: unknown) => {
          if (controller.signal.aborted) return;
          setLocationResults([]);
          setLocationNotice(
            searchError instanceof Error ? "Location search is temporarily unavailable." : null,
          );
        });
    }, LOCATION_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lookupQuery]);

  function type(value: string) {
    setLocation(value);
    setLookupQuery(value);
    setLocationNotice(null);
  }

  function choose(result: LocationResult) {
    setLocation(result.label);
    setLookupQuery("");
    setLocationResults([]);
    setLocationNotice(null);
  }

  const longEnough = lookupQuery.trim().length >= LOCATION_SEARCH_MIN_LENGTH;
  return {
    location,
    results: longEnough ? locationResults : [],
    notice: locationNotice,
    type,
    choose,
  };
}
