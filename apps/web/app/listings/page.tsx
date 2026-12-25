import Link from "next/link";
import { CommuteResults } from "@/features/matching/components/commute-results";
import MapSearch from "@/features/map/explore/map-client";
import { ApiError } from "@/shared/api/client";
import { getAmenities } from "@/features/listings/listings.api";
import type { Amenity } from "@/features/listings/listings.types";
import { SearchFilters } from "@/features/search/components/search-filters";
import { SearchResults, type SearchFailure } from "@/features/search/components/search-results";
import {
  normalizeSearch,
  toQueryString,
  viewHref,
  type NormalizedSearch,
  type RawSearchParams,
} from "@/features/search/listing-search";
import { searchListings, type ListingPage } from "@/features/search/search.api";
import "@/features/listings/listings.css";

function ViewSwitch({ search }: { search: NormalizedSearch }) {
  return (
    <nav className="view-switch" aria-label="Show results as">
      {(["list", "map"] as const).map((view) => (
        <Link
          key={view}
          className={`button${search.view === view ? "" : " secondary"}`}
          href={viewHref(search, view)}
          aria-current={search.view === view ? "page" : undefined}
        >
          {view === "list" ? "List" : "Map"}
        </Link>
      ))}
    </nav>
  );
}

function Results(props: React.ComponentProps<typeof SearchResults>) {
  const { search } = props;
  const filters = toQueryString(search, 1);
  if (search.view === "map") return <MapSearch key={filters} filters={filters} />;
  const { city, area, maxPrice, bedrooms } = search.single;
  if (search.commute)
    return (
      <CommuteResults
        commute={search.commute}
        city={city ?? area}
        maxPrice={maxPrice}
        bedrooms={bedrooms}
      />
    );
  return <SearchResults {...props} />;
}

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
  // The map and the commute ranking load their own listings in the browser.
  const listed = search.view === "list" && !search.commute;
  const [listingResult, amenityResult] = await Promise.allSettled([
    listed ? searchListings(toQueryString(search)) : Promise.resolve(null),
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
    <main className={search.view === "map" ? "map-page" : "browse"}>
      <div className="eyebrow">Explore</div>
      <h1>Find your next space.</h1>

      <SearchFilters search={search} amenities={amenities} />
      <ViewSwitch search={search} />
      <Results search={search} result={result} failure={failure} />
    </main>
  );
}
