import { Suspense } from "react";
import Link from "next/link";
import { ListingView } from "@/features/listing-page/listing-view";
import { getListingRating } from "@/features/listing-page/listing-rating.api";
import { getListing } from "@/features/listings/listings.api";
import { type Listing } from "@/features/listings/listings.types";
import {
  NeighbourhoodCard,
  NeighbourhoodSkeleton,
} from "@/features/neighbourhood/components/neighbourhood-card";
import "@/features/listings/listing-detail.css";
import "@/features/listing-page/listing-page.css";

export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let listing: Listing | null;
  try {
    listing = await getListing(id);
  } catch {
    return (
      <main className="detail">
        <div className="panel">
          <h1>This listing is temporarily unavailable</h1>
          <p className="muted">Please try again in a moment.</p>
          <Link href="/listings">Back to listings</Link>
        </div>
      </main>
    );
  }
  if (!listing)
    return (
      <main className="detail">
        <div className="panel">
          <h1>Listing not found</h1>
          <Link href="/listings">Back to listings</Link>
        </div>
      </main>
    );

  return (
    <ListingView
      listing={listing}
      rating={await getListingRating(listing.id)}
      neighbourhood={
        <Suspense fallback={<NeighbourhoodSkeleton />}>
          <NeighbourhoodCard listingId={listing.id} />
        </Suspense>
      }
    />
  );
}
