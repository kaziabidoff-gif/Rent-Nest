import Link from "next/link";
import { getListings, type Listing } from "../lib/api";
import { ListingCard } from "./components/listing-card";

export default async function Home() {
  let listings: Listing[] = [];
  try {
    listings = await getListings("?type=LONG_TERM");
  } catch {
    // The landing page still renders without listings when the API is unavailable.
  }

  return (
    <main>
      <section className="hero">
        <div>
          <div className="eyebrow">A softer way to search</div>
          <h1>Find a place to feel at home.</h1>
          <p>Discover thoughtful homes, stays and spaces across Bangladesh — with the details you need to choose confidently.</p>
          <div className="hero-actions">
            <Link className="button" href="/listings">Explore homes</Link>
            <Link className="button secondary" href="/sign-up">Create an account</Link>
          </div>
        </div>
        <div className="hero-art" aria-label="Abstract illustration of a home" />
      </section>
      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Made for real life</div>
            <h2>Spaces worth coming home to</h2>
          </div>
          <Link href="/listings">View all →</Link>
        </div>
        {listings.length ? (
          <div className="listing-grid">
            {listings.slice(0, 3).map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </div>
        ) : (
          <div className="panel">
            <h3>New listings are arriving soon.</h3>
            <p className="muted">Explore the marketplace to check back when providers publish their spaces.</p>
          </div>
        )}
      </section>
    </main>
  );
}
