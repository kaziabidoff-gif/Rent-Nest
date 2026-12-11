import { getListings, type Listing } from "../../lib/api";
import { ListingCard } from "../components/listing-card";

type SearchParams = { q?: string; type?: string; propertyType?: string };

export default async function ListingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.type) query.set("type", params.type);
  if (params.propertyType) query.set("propertyType", params.propertyType);

  let listings: Listing[] = [];
  let failed = false;
  try {
    listings = await getListings(query.size ? `?${query}` : "");
  } catch {
    failed = true;
  }

  return (
    <main className="browse">
      <div className="eyebrow">Explore</div>
      <h1>Find your next space.</h1>
      <form className="search-bar">
        <input name="q" defaultValue={params.q} placeholder="Search by city, neighbourhood or title" />
        <select name="type" defaultValue={params.type ?? ""}>
          <option value="">All spaces</option>
          <option value="LONG_TERM">Long-term homes</option>
          <option value="SHORT_TERM">Short-term stays</option>
        </select>
        {params.propertyType && <input type="hidden" name="propertyType" value={params.propertyType} />}
        <button className="button" type="submit">Search</button>
      </form>
      {failed ? (
        <div className="panel">
          <h3>We could not load listings.</h3>
          <p className="muted">Check that the API is running and try again.</p>
        </div>
      ) : listings.length ? (
        <div className="listing-grid">
          {listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
        </div>
      ) : (
        <div className="panel">
          <h3>No spaces match your search.</h3>
          <p className="muted">Try a different neighbourhood or clear your filters.</p>
        </div>
      )}
    </main>
  );
}
