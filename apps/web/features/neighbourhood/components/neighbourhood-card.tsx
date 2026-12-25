import Link from "next/link";
import { COPY, getListingInsights, type ListingInsights } from "../neighbourhood.api";
import { NeighbourhoodCategories } from "./neighbourhood-categories";
import "./neighbourhood.css";

export function NeighbourhoodSkeleton() {
  return (
    <div className="panel neighbourhood" id="neighbourhood" aria-busy="true">
      <h2>
        {COPY.title} <span className="muted">· within 1 km</span>
      </h2>
      <div className="neighbourhood-skeleton" />
    </div>
  );
}

/** Server component: fetches insights and always renders a card, even when the fetch fails. */
export async function NeighbourhoodCard({ listingId }: { listingId: string }) {
  let insights: ListingInsights | null = null;
  try {
    insights = await getListingInsights(listingId, { revalidate: 3600 });
  } catch {
    insights = null;
  }

  return (
    <div className="panel neighbourhood" id="neighbourhood" style={{ marginTop: 20 }}>
      <div className="neighbourhood-head">
        <h2>
          {COPY.title} <span className="muted">· within 1 km</span>
        </h2>
        {insights?.status === "ok" && (
          <Link
            className="button"
            href={`/listings?view=map&listing=${encodeURIComponent(listingId)}`}
          >
            View on map
          </Link>
        )}
      </div>
      {!insights && (
        <p className="muted">
          {COPY.error} <Link href={`/listings/${listingId}#neighbourhood`}>Reload the page</Link> to
          try again.
        </p>
      )}
      {insights?.status === "no_location" && <p className="muted">{COPY.noLocation}</p>}
      {insights?.status === "ok" && (
        <>
          {insights.stale && <p className="muted">{COPY.stale}</p>}
          <NeighbourhoodCategories categories={insights.categories} />
        </>
      )}
      <p className="muted neighbourhood-footer">
        {COPY.footer}{" "}
        <a href={COPY.copyrightUrl} target="_blank" rel="noopener noreferrer">
          © OpenStreetMap contributors
        </a>
      </p>
    </div>
  );
}
