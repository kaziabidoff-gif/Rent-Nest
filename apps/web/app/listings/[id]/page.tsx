import Link from "next/link";
import { BookingActions } from "../../components/booking-actions";
import { getListing } from "../../../lib/api";
import { ReviewsSection } from "../../components/reviews-section";

export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListing(id);
  if (!listing) return <main className="detail"><div className="panel"><h1>Listing not found</h1><Link href="/listings">Back to listings</Link></div></main>;
  const shortTerm = listing.listingType === "SHORT_TERM" ? listing.shortTermDetails : null;
  const longTerm = listing.listingType === "LONG_TERM" ? listing.longTermDetails : null;
  return <main className="detail"><Link href="/listings">← Back to listings</Link><div className="detail-hero"><div><div className="eyebrow">{listing.listingType.replaceAll("_", " ")}</div><h1>{listing.title}</h1><p>{listing.area ? `${listing.area}, ` : ""}{listing.city}</p></div></div><div className="detail-content"><section><div className="panel"><h2>About this space</h2><p>{listing.description}</p></div><div className="panel" style={{ marginTop: 20 }}><h2>What it offers</h2><p>{listing.amenities.length ? listing.amenities.map((amenity) => amenity.name).join(" · ") : "Details from the provider are coming soon."}</p></div></section><aside className="panel">{shortTerm ? <BookingActions listing={{ id: listing.id, price: listing.price, durationUnit: shortTerm.durationUnit, capacity: shortTerm.capacity, checkInTime: shortTerm.checkInTime, checkOutTime: shortTerm.checkOutTime }} /> : longTerm ? <><div className="eyebrow">Starting from</div><h2>৳{listing.price} <span className="muted">/ month</span></h2><p className="muted">Prices and availability are confirmed by the provider.</p><Link className="button" href="/sign-in">Sign in to enquire</Link></> : <><h2>Booking details unavailable</h2><p className="muted">This listing does not have the required rental details yet.</p></>}</aside></div><ReviewsSection listingId={listing.id} /></main>;
}
