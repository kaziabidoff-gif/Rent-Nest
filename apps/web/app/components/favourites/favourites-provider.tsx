"use client";

import { useAuth } from "@clerk/nextjs";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, getFavourites, removeFavourite, saveFavourite, type FavouriteItem, type Listing } from "../../../lib/api";

type LoadState = "signed-out" | "loading" | "ready" | "error";

type FavouritesContextValue = {
  /** Saved listings, newest first (only published listings are returned by the API). */
  items: FavouriteItem[];
  state: LoadState;
  isSignedIn: boolean;
  isSaved: (listingId: string) => boolean;
  isPending: (listingId: string) => boolean;
  /** Optimistically saves or removes a listing; rolls back and shows a message if the API call fails. */
  toggle: (listing: Listing) => Promise<void>;
  reload: () => void;
};

const FavouritesContext = createContext<FavouritesContextValue | null>(null);

/**
 * Loads the signed-in user's favourites once and shares them with every heart button, card and the
 * /favourites page, so public listing pages stay cacheable and never depend on who is signed in.
 */
export function FavouritesProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [items, setItems] = useState<FavouriteItem[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired.");
        const saved = await getFavourites(token);
        if (!cancelled) { setItems(saved); setLoadState("ready"); }
      } catch {
        if (!cancelled) setLoadState("error");
      }
    })();
    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn, getToken, reloadKey]);

  useEffect(() => () => { if (messageTimer.current) clearTimeout(messageTimer.current); }, []);

  const showMessage = useCallback((text: string) => {
    setMessage(text);
    if (messageTimer.current) clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), 5000);
  }, []);

  const savedIds = useMemo(() => new Set(items.map((item) => item.listingId)), [items]);
  const signedIn = Boolean(isLoaded && isSignedIn);
  // Signed-out state is derived rather than stored, so signing out never leaves stale hearts behind.
  const state: LoadState = !isLoaded ? "loading" : !isSignedIn ? "signed-out" : loadState;
  const visibleItems = useMemo(() => (signedIn ? items : []), [signedIn, items]);

  const toggle = useCallback(async (listing: Listing) => {
    if (!signedIn || pending.has(listing.id)) return;
    const wasSaved = savedIds.has(listing.id);
    const previous = items;
    setPending((current) => new Set(current).add(listing.id));
    // Optimistic update: the heart changes immediately.
    setItems(wasSaved
      ? items.filter((item) => item.listingId !== listing.id)
      : [{ listingId: listing.id, savedAt: new Date().toISOString(), listing }, ...items]);
    try {
      const token = await getToken();
      if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Please sign in again.");
      if (wasSaved) await removeFavourite(token, listing.id);
      else await saveFavourite(token, listing.id);
    } catch (error) {
      setItems(previous);
      showMessage(error instanceof ApiError && error.status === 404
        ? "This listing is no longer available to save."
        : `We could not ${wasSaved ? "remove" : "save"} “${listing.title}”. Please try again.`);
    } finally {
      setPending((current) => { const next = new Set(current); next.delete(listing.id); return next; });
    }
  }, [signedIn, pending, savedIds, items, getToken, showMessage]);

  const value = useMemo<FavouritesContextValue>(() => ({
    items: visibleItems,
    state,
    isSignedIn: signedIn,
    isSaved: (listingId) => signedIn && savedIds.has(listingId),
    isPending: (listingId) => pending.has(listingId),
    toggle,
    reload: () => { setLoadState("loading"); setReloadKey((key) => key + 1); },
  }), [visibleItems, state, signedIn, savedIds, pending, toggle]);

  return (
    <FavouritesContext.Provider value={value}>
      {children}
      <div className="favourite-toast" role="status" aria-live="polite">{message}</div>
    </FavouritesContext.Provider>
  );
}

export function useFavourites(): FavouritesContextValue {
  const context = useContext(FavouritesContext);
  if (!context) throw new Error("useFavourites must be used inside <FavouritesProvider>.");
  return context;
}
