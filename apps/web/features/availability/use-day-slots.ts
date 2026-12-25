"use client";

import { useCallback, useEffect, useState } from "react";
import { availabilityApi, type DaySlots } from "./availability.api";
import type { DateKey } from "./calendar-math";

type Result = { key: string; data: DaySlots | null; failed: boolean };

/**
 * Loads the time slots of one day. The result is tagged with the request it answers, so "loading" is derived
 * (no result for the current request yet) instead of being set from inside the effect. `reload` refetches.
 */
export function useDaySlots(listingId: string, date: DateKey | null) {
  const [result, setResult] = useState<Result | null>(null);
  const [nonce, setNonce] = useState(0);
  const key = date ? `${listingId}|${date}|${nonce}` : null;

  useEffect(() => {
    if (!date || !key) return;
    const controller = new AbortController();
    availabilityApi
      .slots(listingId, date, controller.signal)
      .then((data) => setResult({ key, data, failed: false }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, data: null, failed: true });
      });
    return () => controller.abort();
  }, [listingId, date, key]);

  const current = result && result.key === key ? result : null;
  const status: "idle" | "loading" | "ready" | "error" = !key
    ? "idle"
    : !current
      ? "loading"
      : current.failed
        ? "error"
        : "ready";
  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return { data: current?.data ?? null, status, reload };
}
