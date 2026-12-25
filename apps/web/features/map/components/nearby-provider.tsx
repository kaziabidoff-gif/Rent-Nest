"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getMapListings } from "../map.api";
import { type Listing } from "@/features/listings/listings.types";
import { DHAKA, NEARBY_RADIUS_M, boundsAround, withinRadius } from "./geo";

type Coords = { lat: number; lng: number };
export type NearbyState = {
  /** User position, or null while showing the Dhaka default. */
  position: Coords | null;
  center: Coords;
  listings: Listing[];
  status: "loading" | "ready" | "error";
  /** True after a denied or timed-out location request. */
  locationOff: boolean;
  locating: boolean;
  locate: () => void;
  retry: () => void;
};

const NearbyContext = createContext<NearbyState | null>(null);
const SESSION_KEY = "rn.coords";
const LOCATE_TIMEOUT_MS = 5000;

function readSession(): Coords | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Coords;
    return Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Location and the listings inside the fixed 1 km circle, shared by the map panel and the "Nearby now"
 * card. No location prompt on load: it locates by itself only when permission is already granted or
 * the position was kept for this tab; otherwise only when the user presses "Use my location".
 * Coordinates stay in this browser tab (sessionStorage) and are never sent anywhere but the listings
 * search (as a bounding box).
 */
export function NearbyProvider({ children }: { children: React.ReactNode }) {
  const [position, setPosition] = useState<Coords | null>(null);
  const [locationOff, setLocationOff] = useState(false);
  const [locating, setLocating] = useState(false);
  const [listings, setListings] = useState<Listing[]>([]);
  const [status, setStatus] = useState<NearbyState["status"]>("loading");
  const [attempt, setAttempt] = useState(0);

  const center = useMemo<Coords>(() => position ?? { lat: DHAKA[0], lng: DHAKA[1] }, [position]);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationOff(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const next = { lat: result.coords.latitude, lng: result.coords.longitude };
        try {
          window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
        } catch {
          /* optional */
        }
        setPosition(next);
        setLocationOff(false);
        setLocating(false);
      },
      () => {
        setLocationOff(true);
        setLocating(false);
      },
      { timeout: LOCATE_TIMEOUT_MS },
    );
  }, []);

  useEffect(() => {
    const kept = readSession();
    // Restoring this tab's last position happens after mount (sessionStorage is browser-only).
    if (kept) {
      void Promise.resolve().then(() => setPosition(kept));
      return;
    }
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((result) => {
        if (result.state === "granted") locate();
      })
      .catch(() => undefined);
  }, [locate]);

  useEffect(() => {
    let cancelled = false;
    const box = boundsAround(center, NEARBY_RADIUS_M);
    getMapListings(`?north=${box.north}&south=${box.south}&east=${box.east}&west=${box.west}`)
      .then((items) => {
        if (!cancelled) {
          setListings(withinRadius(items, center, NEARBY_RADIUS_M));
          setStatus("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [center, attempt]);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((value) => value + 1);
  }, []);
  const value = useMemo(
    () => ({ position, center, listings, status, locationOff, locating, locate, retry }),
    [position, center, listings, status, locationOff, locating, locate, retry],
  );
  return <NearbyContext.Provider value={value}>{children}</NearbyContext.Provider>;
}

export function useNearby(): NearbyState {
  const context = useContext(NearbyContext);
  if (!context) throw new Error("useNearby must be used inside NearbyProvider.");
  return context;
}
