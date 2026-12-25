import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { availabilityApi, type Agenda } from "./availability.api";
import type { MonthKey } from "./calendar-math";

type Loaded = { key: string; agenda: Agenda | null; failed: boolean };

/** One month of the host's bookings, visits and blocks, for one listing or all of them. */
export function useHostAgenda(month: MonthKey, listingId: string) {
  const { getToken } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Kept apart from `loaded` so the listing picker does not empty while another month loads.
  const [listings, setListings] = useState<Agenda["listings"]>([]);
  const key = `${month}|${listingId}|${reloadKey}`;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error();
        const agenda = await availabilityApi.agenda(token, month, listingId || undefined);
        if (cancelled) return;
        setListings(agenda.listings);
        setLoaded({ key, agenda, failed: false });
      } catch {
        if (!cancelled) setLoaded({ key, agenda: null, failed: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, month, listingId, key]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const current = loaded && loaded.key === key ? loaded : null;
  return { current, listings, reload };
}
