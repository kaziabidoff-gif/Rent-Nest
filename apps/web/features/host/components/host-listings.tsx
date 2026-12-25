"use client";

import { useAuth } from "@clerk/nextjs";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getMyListings } from "@/features/long-term/long-term.api";
import { getProviderListings } from "@/features/venues/venues.api";
import { type Listing } from "@/features/listings/listings.types";

type HostListingsValue = {
  listings: Listing[];
  status: "loading" | "ready" | "error";
  retry: () => void;
};
const HostListingsContext = createContext<HostListingsValue | null>(null);

/** The host's own listings (long-term and short-term), loaded once for the overview cards and the map. */
export function HostListingsProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [state, setState] = useState<{ listings: Listing[]; status: HostListingsValue["status"] }>({
    listings: [],
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("no token");
        const [longTerm, shortTerm] = await Promise.all([
          getMyListings(token),
          getProviderListings(token),
        ]);
        const byId = new Map<string, Listing>();
        for (const listing of [...longTerm, ...shortTerm]) byId.set(listing.id, listing);
        if (!cancelled) setState({ listings: [...byId.values()], status: "ready" });
      } catch {
        if (!cancelled) setState({ listings: [], status: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken, attempt]);

  const retry = useCallback(() => {
    setState((current) => ({ ...current, status: "loading" }));
    setAttempt((value) => value + 1);
  }, []);
  const value = useMemo(() => ({ ...state, retry }), [state, retry]);
  return <HostListingsContext.Provider value={value}>{children}</HostListingsContext.Provider>;
}

export function useHostListings(): HostListingsValue {
  const value = useContext(HostListingsContext);
  if (!value) throw new Error("useHostListings must be used inside HostListingsProvider.");
  return value;
}
