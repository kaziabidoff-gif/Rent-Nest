"use client";

import { useCallback, useEffect, useState } from "react";
import { getMapListings, type Listing } from "../../listings/api";
import { homeMapQuery, type HomeKind, type MapBox } from "./home-map-query";

const MOVE_DEBOUNCE_MS = 250;
type Result = { listings: Listing[]; status: "loading" | "ready" | "error" };

/** Loads the places of one kind inside the visible box, a moment after the map stops moving. */
export function useHomeMap(kind: HomeKind) {
  const [box, setBox] = useState<MapBox | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>({ listings: [], status: "loading" });

  useEffect(() => {
    if (!box) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      getMapListings(homeMapQuery(kind, box))
        .then((listings) => { if (!cancelled) setResult({ listings, status: "ready" }); })
        .catch(() => { if (!cancelled) setResult({ listings: [], status: "error" }); });
    }, MOVE_DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [kind, box, attempt]);

  const retry = useCallback(() => { setResult({ listings: [], status: "loading" }); setAttempt((value) => value + 1); }, []);
  return { ...result, setBox, retry };
}
