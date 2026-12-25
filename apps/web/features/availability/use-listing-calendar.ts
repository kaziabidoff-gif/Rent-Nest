"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { availabilityApi, type ListingCalendar } from "./availability.api";
import { addMonths, type CalendarDay, type DateKey, type MonthKey } from "./calendar-math";

export type CalendarState = {
  meta: Omit<ListingCalendar, "days"> | null;
  days: Record<DateKey, CalendarDay>;
  status: "loading" | "ready" | "error";
  error: string;
  reload: () => void;
};

/**
 * Loads a listing's calendar for the visible month plus the next one (so a stay can cross a month boundary) and
 * keeps every date it has seen. `reload` clears the cache, e.g. after another guest took the time.
 */
export function useListingCalendar(listingId: string, month: MonthKey): CalendarState {
  const [meta, setMeta] = useState<CalendarState["meta"]>(null);
  const [days, setDays] = useState<Record<DateKey, CalendarDay>>({});
  const [status, setStatus] = useState<CalendarState["status"]>("loading");
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const loaded = useRef<Set<MonthKey>>(new Set());
  const lastNonce = useRef(0);

  useEffect(() => {
    if (lastNonce.current !== nonce) {
      loaded.current = new Set();
      lastNonce.current = nonce;
    }
    if (loaded.current.has(month) && loaded.current.has(addMonths(month, 1))) {
      setStatus("ready");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    availabilityApi
      .calendar(listingId, month, 2, controller.signal)
      .then(({ days: fresh, ...rest }) => {
        loaded.current.add(month);
        loaded.current.add(addMonths(month, 1));
        setMeta(rest);
        setDays((current) => ({
          ...(nonce === lastNonce.current && loaded.current.size > 2 ? current : {}),
          ...Object.fromEntries(fresh.map((day) => [day.date, day])),
        }));
        setStatus("ready");
        setError("");
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setStatus("error");
          setError(cause instanceof Error ? cause.message : "");
        }
      });
    return () => controller.abort();
  }, [listingId, month, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return { meta, days, status, error, reload };
}
