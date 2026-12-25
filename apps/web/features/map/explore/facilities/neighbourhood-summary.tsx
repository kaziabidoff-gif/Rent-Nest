"use client";
import { useEffect, useState } from "react";
import {
  getListingInsights,
  type ListingInsights,
} from "@/features/neighbourhood/neighbourhood.api";

/** One-line summary for a selected listing, e.g. "12 food · 3 health · nearest mosque ~4 min". */
export function NeighbourhoodSummary({ listingId }: { listingId: string }) {
  const [state, setState] = useState<{ id: string; insights: ListingInsights | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getListingInsights(listingId, { signal: controller.signal })
      .then((insights) => setState({ id: listingId, insights }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ id: listingId, insights: null });
      });
    return () => controller.abort();
  }, [listingId]);

  if (!state || state.id !== listingId) return <small>Loading neighbourhood…</small>;
  const { insights } = state;
  if (!insights || insights.status !== "ok") return null;

  const counts = insights.categories
    .filter((category) => category.count > 0)
    .slice(0, 3)
    .map((category) => `${category.count} ${category.label.split(" ")[0].toLowerCase()}`);
  const mosque = insights.categories
    .find((category) => category.id === "worship")
    ?.places.find((place) => place.subtypeLabel === "Mosque");
  const parts = [...counts, ...(mosque ? [`nearest mosque ~${mosque.walkingMinutes} min`] : [])];
  return (
    <small>
      {parts.length
        ? `${parts.join(" · ")} (OpenStreetMap)`
        : "No nearby places found in OpenStreetMap"}
    </small>
  );
}
