"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  COPY,
  getFacilities,
  NeighbourhoodError,
  type Facility,
} from "@/features/neighbourhood/neighbourhood.api";

export const FACILITY_MIN_ZOOM = 14;
const MAX_SPAN_DEG = 0.1; // keep in step with the API's MAP_FACILITY_MAX_SPAN_DEG default
const DEBOUNCE_MS = 500;

export type ViewBounds = { north: number; south: number; east: number; west: number };
type Origin = { latitude: number; longitude: number } | null;

/** Centre the request on the view and never ask for more than the API allows (with a little slack). */
function cap(bounds: ViewBounds): ViewBounds {
  const centreLat = (bounds.north + bounds.south) / 2;
  const centreLng = (bounds.east + bounds.west) / 2;
  const halfLat = Math.min((bounds.north - bounds.south) / 2, MAX_SPAN_DEG / 2 - 0.001);
  const halfLng = Math.min((bounds.east - bounds.west) / 2, MAX_SPAN_DEG / 2 - 0.001);
  return {
    north: centreLat + halfLat,
    south: centreLat - halfLat,
    east: centreLng + halfLng,
    west: centreLng - halfLng,
  };
}

export function useFacilities({
  bounds,
  zoom,
  enabled,
  origin,
}: {
  bounds: ViewBounds | null;
  zoom: number;
  enabled: Set<string>;
  origin: Origin;
}) {
  const [items, setItems] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const last = useRef<{ key: string; categories: Set<string> } | null>(null);

  const active = Boolean(bounds) && zoom >= FACILITY_MIN_ZOOM && enabled.size > 0;
  const boundsKey = bounds
    ? `${bounds.north.toFixed(3)}:${bounds.south.toFixed(3)}:${bounds.east.toFixed(3)}:${bounds.west.toFixed(3)}`
    : "";
  const requestKey = `${boundsKey}|${origin ? `${origin.latitude},${origin.longitude}` : ""}|${retryToken}`;
  const enabledKey = [...enabled].sort().join(",");

  useEffect(() => {
    if (!active || !bounds) return;
    const previous = last.current;
    // Toggling a category off needs no request; toggling on requests only when it was not already fetched.
    if (
      previous &&
      previous.key === requestKey &&
      [...enabled].every((id) => previous.categories.has(id))
    )
      return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const result = await getFacilities(
          { ...cap(bounds), categories: [...enabled], origin: origin ?? undefined },
          controller.signal,
        );
        last.current = { key: requestKey, categories: new Set(enabled) };
        setItems(result.items);
        setStale(result.stale);
        setTruncated(result.truncated);
        setMessage(null);
        setLoaded(true);
      } catch (error) {
        if (controller.signal.aborted) return;
        // Keep the markers already on the map; only report the problem.
        if (error instanceof NeighbourhoodError && error.status === 429) {
          setMessage(
            error.retryAfter ? `${COPY.rateLimited} (${error.retryAfter}s)` : COPY.rateLimited,
          );
        } else {
          setMessage("Nearby places could not be loaded.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `enabledKey` stands in for the `enabled` Set so the effect reruns only when its contents change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, requestKey, enabledKey, origin?.latitude, origin?.longitude]);

  const retry = useCallback(() => {
    last.current = null;
    setRetryToken((value) => value + 1);
  }, []);

  const visible = active ? items.filter((item) => enabled.has(item.category)) : [];
  return {
    items: visible,
    loading: active && loading,
    message: active ? message : null,
    stale,
    truncated,
    loaded,
    active,
    retry,
  };
}
