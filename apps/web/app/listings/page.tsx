import Link from "next/link";
import { ApiError } from "../../shared/api/client";
import {
  getAmenities,
  searchListings,
  type Amenity,
  type ListingPage,
  type ShortTermCategory,
} from "../../features/listings/api";
import { CATEGORY_LABELS } from "../../features/listings/listing-format";
import {
  SORT_LABELS,
  activeDrawerFilterCount,
  hasAnyFilter,
  normalizeSearch,
  toQueryString,
  type RawSearchParams,
} from "../../features/listings/listing-search";
import { ListingCard } from "../../features/listings/components/listing-card";
import "../../features/listings/listings.css";

const CATEGORIES = Object.entries(CATEGORY_LABELS) as Array<[ShortTermCategory, string]>;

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
  const { single, multi } = search;

  let result: ListingPage | null = null;
  let failure: { message: string; details: string[] } | null = null;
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

  const drawerCount = activeDrawerFilterCount(search);
  const pagination = result?.pagination;
  const filtered = hasAnyFilter(search);

  return (
    <main className="browse">
      <div className="eyebrow">Explore</div>
      <h1>Find your next space.</h1>

      <form
        className="search-filters"
        action="/listings"
        method="get"
        role="search"
        aria-label="Search listings"
      >
        <div className="search-bar">
          <label className="visually-hidden" htmlFor="filter-q">
            Keyword
          </label>
          <input
            id="filter-q"
            name="q"
            defaultValue={single.q}
            placeholder="Search by title, neighbourhood or city"
            maxLength={100}
          />
          <label className="visually-hidden" htmlFor="filter-city">
            City
          </label>
          <input
            id="filter-city"
            name="city"
            defaultValue={single.city}
            placeholder="City"
            maxLength={100}
          />
          <label className="visually-hidden" htmlFor="filter-type">
            Listing type
          </label>
          <select id="filter-type" name="type" defaultValue={single.type ?? ""}>
            <option value="">All spaces</option>
            <option value="LONG_TERM">Long-term homes</option>
            <option value="SHORT_TERM">Short-term stays &amp; venues</option>
            <option value="EXPERIENCE">Experiences</option>
          </select>
          <label className="visually-hidden" htmlFor="filter-sort">
            Sort by
          </label>
          <select id="filter-sort" name="sort" defaultValue={single.sort ?? "newest"}>
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button className="button" type="submit">
            Search
          </button>
        </div>

        <details className="filter-drawer" open={drawerCount > 0}>
          <summary>
            More filters{drawerCount > 0 && <span className="filter-badge">{drawerCount}</span>}
          </summary>
          <div className="filter-grid">
            <fieldset>
              <legend>
                Category <span className="muted">(short-term)</span>
              </legend>
              <div className="check-list">
                {CATEGORIES.map(([value, label]) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      name="category"
                      value={value}
                      defaultChecked={multi.category.includes(value)}
                    />{" "}
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>Price (BDT)</legend>
              <div className="range-row">
                <label>
                  Min
                  <input
                    type="number"
                    name="minPrice"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    defaultValue={single.minPrice}
                  />
                </label>
                <label>
                  Max
                  <input
                    type="number"
                    name="maxPrice"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    defaultValue={single.maxPrice}
                  />
                </label>
              </div>
              <p className="filter-hint muted">
                Homes are priced per month; stays and venues per hour, session or day. Choose a
                listing type for a meaningful range.
              </p>
              <label>
                Area or neighbourhood
                <input
                  name="area"
                  defaultValue={single.area}
                  maxLength={100}
                  placeholder="e.g. Gulshan"
                />
              </label>
            </fieldset>

            <fieldset>
              <legend>Size</legend>
              <label>
                Guests (at least)
                <input
                  type="number"
                  name="minCapacity"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  defaultValue={single.minCapacity}
                />
              </label>
              <p className="filter-hint muted">Applies to stays and venues.</p>
              <label>
                Bedrooms (at least)
                <input
                  type="number"
                  name="bedrooms"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  defaultValue={single.bedrooms}
                />
              </label>
              <p className="filter-hint muted">Applies to long-term homes.</p>
            </fieldset>

            {amenities.length > 0 && (
              <fieldset className="facility-fieldset">
                <legend>
                  Facilities <span className="muted">(must have all)</span>
                </legend>
                <div className="check-list">
                  {amenities.map((amenity) => (
                    <label key={amenity.id}>
                      <input
                        type="checkbox"
                        name="amenities"
                        value={amenity.id}
                        defaultChecked={multi.amenities.includes(amenity.id)}
                      />{" "}
                      {amenity.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
          {single.propertyType && (
            <input type="hidden" name="propertyType" value={single.propertyType} />
          )}
          <div className="filter-actions">
            <button className="button" type="submit">
              Apply filters
            </button>
            <Link className="button secondary" href="/listings">
              Clear all
            </Link>
          </div>
        </details>
      </form>

      {failure ? (
        <div className="panel" role="alert">
          <h3>{failure.message}</h3>
          {failure.details.map((detail) => (
            <p className="muted" key={detail}>
              {detail}
            </p>
          ))}
          {filtered && <Link href="/listings">Clear all filters</Link>}
        </div>
      ) : result && result.data.length > 0 && pagination ? (
        <>
          <p className="result-summary muted" aria-live="polite">
            {pagination.total} {pagination.total === 1 ? "space" : "spaces"} found
            {pagination.totalPages > 1 && (
              <>
                {" "}
                · page {pagination.page} of {pagination.totalPages}
              </>
            )}
          </p>
          <div className="listing-grid">
            {result.data.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
          {pagination.totalPages > 1 && (
            <nav className="pagination" aria-label="Search result pages">
              {pagination.page > 1 ? (
                <Link
                  className="button secondary"
                  href={`/listings${toQueryString(search, pagination.page - 1)}`}
                  rel="prev"
                >
                  ← Previous
                </Link>
              ) : (
                <span className="button secondary disabled" aria-disabled="true">
                  ← Previous
                </span>
              )}
              <span className="muted">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              {pagination.page < pagination.totalPages ? (
                <Link
                  className="button secondary"
                  href={`/listings${toQueryString(search, pagination.page + 1)}`}
                  rel="next"
                >
                  Next →
                </Link>
              ) : (
                <span className="button secondary disabled" aria-disabled="true">
                  Next →
                </span>
              )}
            </nav>
          )}
        </>
      ) : (
        <div className="panel">
          <h3>
            {pagination && pagination.total > 0
              ? "This page is empty."
              : "No spaces match your search."}
          </h3>
          <p className="muted">
            {pagination && pagination.total > 0
              ? "Go back to the first page of results."
              : "Try a different neighbourhood or clear your filters."}
          </p>
          {pagination && pagination.total > 0 ? (
            <Link href={`/listings${toQueryString(search, 1)}`}>First page</Link>
          ) : (
            filtered && <Link href="/listings">Clear all filters</Link>
          )}
        </div>
      )}
    </main>
  );
}
