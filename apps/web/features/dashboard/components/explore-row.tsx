"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useT } from "@/shared/i18n/provider";
import { EmptyState, ErrorState, Skeleton } from "@/shared/ui/states";
import { SectionCard } from "@/shared/ui/surfaces";
import { getListings } from "@/features/listings/listings.api";
import { type Listing } from "@/features/listings/listings.types";
import { ListingCard } from "@/features/listings/components/listing-card";

/** "More to explore": a card with a responsive grid of listing cards, with loading, empty and error states. */
export function ExploreRow() {
  const { t } = useT();
  const { isLoaded, isSignedIn } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(() => {
    setState("loading");
    getListings("?limit=6")
      .then((items) => {
        setListings(items);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    // Starting a fetch from an effect is the intended pattern; state is set from its callbacks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [isLoaded, isSignedIn, load]);

  const row = useMemo(() => listings.slice(0, 6), [listings]);

  return (
    <SectionCard
      id="more-title"
      title={t("dash.explore.more")}
      icon="layers"
      tone="sand"
      className="explore-row glass-frost hydro hydro-sheer hydro-bl"
      action={{ label: t("dash.viewAll"), href: "/listings" }}
    >
      {state === "loading" && (
        <div className="listing-grid" aria-busy="true">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} height={260} />
          ))}
        </div>
      )}
      {state === "error" && <ErrorState onRetry={load} />}
      {state === "ready" && row.length === 0 && (
        <EmptyState
          title="New listings are arriving soon."
          body="Check back soon as providers publish their spaces."
        />
      )}
      {state === "ready" && row.length > 0 && (
        <div className="listing-grid">
          {row.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}
    </SectionCard>
  );
}
