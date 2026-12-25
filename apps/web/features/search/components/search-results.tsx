import Link from "next/link";
import { ListingCard } from "../../listings/components/listing-card";
import { hasAnyFilter, toQueryString, type NormalizedSearch } from "../listing-search";
import type { ListingPage } from "../search.api";

export type SearchFailure = { message: string; details: string[] };

export function SearchResults({
  search,
  result,
  failure,
}: {
  search: NormalizedSearch;
  result: ListingPage | null;
  failure: SearchFailure | null;
}) {
  const pagination = result?.pagination;
  const filtered = hasAnyFilter(search);

  if (failure) {
    return (
      <div className="panel" role="alert">
        <h3>{failure.message}</h3>
        {failure.details.map((detail) => (
          <p className="muted" key={detail}>
            {detail}
          </p>
        ))}
        {filtered && <Link href="/listings">Clear all filters</Link>}
      </div>
    );
  }

  if (result && result.data.length > 0 && pagination) {
    return (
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
    );
  }

  return (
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
  );
}
