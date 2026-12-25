"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { ListingCard } from "@/features/listings/components/listing-card";
import { useFavourites } from "./favourites-provider";

/**
 * /favourites: the signed-in user's saved listings. Removing a heart removes the card straight away
 * (optimistically). Sign-in is checked in the browser; the API enforces it on every request.
 */
export function FavouritesList() {
  const { isLoaded, isSignedIn } = useAuth();
  const { items, state, reload } = useFavourites();

  useEffect(() => {
    if (isLoaded && !isSignedIn) window.location.replace("/sign-in?redirect_url=/dashboard/saved");
  }, [isLoaded, isSignedIn]);

  return (
    <main className="favourites-page">
      <div className="eyebrow">Your shortlist</div>
      <h1>Saved listings</h1>
      {state === "ready" && items.length > 0 && (
        <p className="muted favourites-count">
          {items.length} saved {items.length === 1 ? "listing" : "listings"}
        </p>
      )}
      {(state === "loading" || state === "signed-out") && (
        <div className="panel">
          <p className="muted">Loading your saved listings…</p>
        </div>
      )}
      {state === "error" && (
        <div className="panel" role="alert">
          <h3>We could not load your saved listings.</h3>
          <p className="muted">Check that the API is running, then try again.</p>
          <button className="button" type="button" onClick={reload}>
            Try again
          </button>
        </div>
      )}
      {state === "ready" && items.length === 0 && (
        <div className="panel">
          <h3>Nothing saved yet.</h3>
          <p className="muted">Tap the heart on any home, stay or venue to keep it here.</p>
          <Link className="button" href="/listings">
            Explore listings
          </Link>
        </div>
      )}
      {state === "ready" && items.length > 0 && (
        <div className="listing-grid">
          {items.map((item) => (
            <ListingCard key={item.listingId} listing={item.listing} />
          ))}
        </div>
      )}
    </main>
  );
}
