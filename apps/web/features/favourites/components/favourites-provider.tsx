"use client";

import { useAuth } from "@clerk/nextjs";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ApiError } from "@/shared/api/client";
import {
  getFavourites,
  removeFavourite,
  saveFavourite,
  type FavouriteItem,
} from "../favourites.api";
import { type Listing } from "@/features/listings/listings.types";

type LoadState = "signed-out" | "loading" | "ready" | "error";

type FavouritesContextValue = {
  /** Saved listings of the current user, newest first (only published listings are returned by the API). */
  items: FavouriteItem[];
  state: LoadState;
  /** True once Clerk has finished loading the session (before that, sign-in state is unknown). */
  authLoaded: boolean;
  isSignedIn: boolean;
  isSaved: (listingId: string) => boolean;
  isPending: (listingId: string) => boolean;
  /** Optimistically saves or removes a listing; rolls back and shows a message if the API call fails. */
  toggle: (listing: Listing) => Promise<void>;
  reload: () => void;
};

/**
 * Favourites loaded for one specific Clerk user. Tagging the list with its owner means a list can
 * never be shown for anyone else: after sign-out, or when a different user signs in, the old list
 * no longer matches and every heart reads as unsaved until the new user's list has loaded.
 */
type OwnedFavourites = { ownerId: string; status: "ready" | "error"; items: FavouriteItem[] };

const FavouritesContext = createContext<FavouritesContextValue | null>(null);

/**
 * Loads the signed-in user's favourites once and shares them with every heart button, card and the
 * /favourites page, so public listing pages stay cacheable and never depend on who is signed in.
 */
export function FavouritesProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const [owned, setOwned] = useState<OwnedFavourites | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The only identity favourites are ever shown for: a loaded, signed-in Clerk user.
  const currentUserId = isLoaded && isSignedIn && userId ? userId : null;

  useEffect(() => {
    if (!currentUserId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired.");
        const saved = await getFavourites(token);
        if (!cancelled) setOwned({ ownerId: currentUserId, status: "ready", items: saved });
      } catch {
        if (!cancelled) setOwned({ ownerId: currentUserId, status: "error", items: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUserId, getToken, reloadKey]);

  useEffect(
    () => () => {
      if (messageTimer.current) clearTimeout(messageTimer.current);
    },
    [],
  );

  const showMessage = useCallback((text: string) => {
    setMessage(text);
    if (messageTimer.current) clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), 5000);
  }, []);

  // Favourites count only if they were loaded for the user who is signed in right now.
  const mine = currentUserId && owned?.ownerId === currentUserId ? owned : null;
  const items = useMemo(() => (mine?.status === "ready" ? mine.items : []), [mine]);
  const savedIds = useMemo(() => new Set(items.map((item) => item.listingId)), [items]);
  const state: LoadState = !isLoaded
    ? "loading"
    : !currentUserId
      ? "signed-out"
      : mine
        ? mine.status
        : "loading";

  const toggle = useCallback(
    async (listing: Listing) => {
      if (!currentUserId || state !== "ready" || pending.has(listing.id)) return;
      const ownerId = currentUserId;
      const wasSaved = savedIds.has(listing.id);
      const previous = items;
      // Only ever modify the list that belongs to the user who clicked.
      const update = (next: FavouriteItem[]) =>
        setOwned((current) =>
          current && current.ownerId === ownerId ? { ...current, items: next } : current,
        );

      setPending((current) => new Set(current).add(listing.id));
      // Optimistic update: the heart changes immediately.
      update(
        wasSaved
          ? items.filter((item) => item.listingId !== listing.id)
          : [{ listingId: listing.id, savedAt: new Date().toISOString(), listing }, ...items],
      );
      try {
        const token = await getToken();
        if (!token)
          throw new ApiError(
            401,
            "UNAUTHENTICATED",
            "Your session has expired. Please sign in again.",
          );
        if (wasSaved) await removeFavourite(token, listing.id);
        else await saveFavourite(token, listing.id);
      } catch (error) {
        update(previous);
        showMessage(
          error instanceof ApiError && error.status === 404
            ? "This listing is no longer available to save."
            : `We could not ${wasSaved ? "remove" : "save"} “${listing.title}”. Please try again.`,
        );
      } finally {
        setPending((current) => {
          const next = new Set(current);
          next.delete(listing.id);
          return next;
        });
      }
    },
    [currentUserId, state, pending, savedIds, items, getToken, showMessage],
  );

  const value = useMemo<FavouritesContextValue>(
    () => ({
      items,
      state,
      authLoaded: isLoaded,
      isSignedIn: Boolean(currentUserId),
      // Signed out, still loading, failed to load, or a list from another user: always unsaved.
      isSaved: (listingId) => state === "ready" && savedIds.has(listingId),
      isPending: (listingId) => pending.has(listingId),
      toggle,
      reload: () => {
        setOwned(null);
        setReloadKey((key) => key + 1);
      },
    }),
    [items, state, isLoaded, currentUserId, savedIds, pending, toggle],
  );

  return (
    <FavouritesContext.Provider value={value}>
      {children}
      <div className="favourite-toast" role="status" aria-live="polite">
        {message}
      </div>
    </FavouritesContext.Provider>
  );
}

export function useFavourites(): FavouritesContextValue {
  const context = useContext(FavouritesContext);
  if (!context) throw new Error("useFavourites must be used inside <FavouritesProvider>.");
  return context;
}
