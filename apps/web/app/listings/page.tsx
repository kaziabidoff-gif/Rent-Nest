import { ApiError } from "@/shared/api/client";
import { getAmenities } from "@/features/listings/listings.api";
import type { Amenity } from "@/features/listings/listings.types";
import { SearchFilters } from "@/features/search/components/search-filters";
import { SearchResults, type SearchFailure } from "@/features/search/components/search-results";
import {
  normalizeSearch,
  toQueryString,
  type RawSearchParams,
} from "@/features/search/listing-search";
import { searchListings, type ListingPage } from "@/features/search/search.api";
import "@/features/listings/listings.css";

/**
 * Unified search (Module 2). A plain GET form keeps every filter in the URL, so searches can be
 * shared and work without JavaScript; the API validates every value.
 */
export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const search = normalizeSearch(await searchParams);

  let result: ListingPage | null = null;
  let failure: SearchFailure | null = null;
  let amenities: Amenity[] = [];
  const [listingResult, amenityResult] = await Promise.allSettled([
    searchListings(toQueryString(search)),
    getAmenities(),
  ]);
  if (listingResult.status === "fulfilled") result = listingResult.value;
  else {
    const error = listingResult.reason;
    failure =
      error instanceof ApiError && error.status === 400
        ? {
            message: "Some filters are not valid.",
            details: error.details.map((issue) => issue.message),
          }
        : {
            message: "We could not load listings.",
            details: ["Check that the API is running and try again."],
          };
  }
  if (amenityResult.status === "fulfilled") amenities = amenityResult.value;

  return (
    <main className="browse">
      <div className="eyebrow">Explore</div>
      <h1>Find your next space.</h1>

      <SearchFilters search={search} amenities={amenities} />

      <SearchResults search={search} result={result} failure={failure} />
    </main>
  );
}
