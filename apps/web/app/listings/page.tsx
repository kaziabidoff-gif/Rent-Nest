import { Suspense } from "react";
import { ExploreScreen } from "@/features/explore/explore-screen";
import { getAmenities } from "@/features/listings/listings.api";
import type { Amenity } from "@/features/listings/listings.types";
import {
  normalizeSearch,
  toQueryString,
  type NormalizedSearch,
  type RawSearchParams,
} from "@/features/search/listing-search";
import { searchListings, type ListingPage } from "@/features/search/search.api";
import "@/features/listings/listings.css";

/** The most the API returns at once, so the map and the list show the same places. */
const PAGE_SIZE = "50";

/** Every kind is fetched, so the kind tiles can switch without another request. */
function apiQuery(search: NormalizedSearch) {
  const query = new URLSearchParams(toQueryString(search));
  query.delete("type");
  query.set("limit", PAGE_SIZE);
  return `?${query}`;
}

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const search = normalizeSearch(params);
  const [result, amenities] = await Promise.all([
    searchListings(apiQuery(search)).catch((): ListingPage | null => null),
    getAmenities().catch((): Amenity[] => []),
  ]);
  const fresh = new URLSearchParams(toQueryString(search));

  return (
    <Suspense>
      <ExploreScreen
        // A new search starts over: results picked by map area belong to the old one.
        key={fresh.toString()}
        listings={result?.data ?? []}
        totalPages={result?.pagination.totalPages ?? 1}
        page={result?.pagination.page ?? 1}
        amenities={amenities}
        commute={search.commute}
        failed={!result}
      />
    </Suspense>
  );
}
