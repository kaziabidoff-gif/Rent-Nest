import Link from "next/link";
import { BookingActions } from "../../components/booking-actions";
import { InquiryActions } from "../../components/inquiry-actions";
import { VisitRequest } from "../../components/visit-request";
import { getListing } from "../../../lib/api";

export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListing(id);
  if (!listing) return <main className="detail"><div className="panel"><h1>Listing not found</h1><Link href="/listings">Back to listings</Link></div></main>;
  const shortTerm = listing.listingType === "SHORT_TERM" ? listing.shortTermDetails : null;
  const longTerm = listing.listingType === "LONG_TERM" ? listing.longTermDetails : null;
  return <main className="detail"><Link href="/listings">← Back to listings</Link><div className="detail-hero"><div><div className="eyebrow">{listing.listingType.replace("_", " ")}</div><h1>{listing.title}</h1><p>{listing.area ? `${listing.area}, ` : ""}{listing.city}</p><p>Provided by {listing.provider.displayName || "Verified provider"}</p></div></div><div className="detail-content"><section><div className="panel"><h2>About this space</h2><p>{listing.description}</p></div><div className="panel" style={{ marginTop: 20 }}><h2>What it offers</h2><p>{listing.amenities.length ? listing.amenities.map((amenity) => amenity.name).join(" · ") : "Details from the provider are coming soon."}</p></div></section><aside>{shortTerm ? <BookingActions listing={{ id: listing.id, price: listing.price, durationUnit: shortTerm.durationUnit, capacity: shortTerm.capacity }} /> : longTerm ? <><div className="panel"><div className="eyebrow">Long-term rental</div><h2>৳{listing.price} <span className="muted">/ month</span></h2>{longTerm.bedrooms !== null && <p>{longTerm.bedrooms} bedrooms{longTerm.bathrooms !== null ? ` · ${longTerm.bathrooms} bathrooms` : ""}</p>}<p className="muted">Ask the provider a question or start a conversation about arranging a visit.</p><h3>Send an inquiry</h3><InquiryActions listingId={listing.id} /></div><div className="panel" style={{ marginTop: 20 }}><div className="eyebrow">Property visit</div><h2>Arrange a viewing</h2><VisitRequest listingId={listing.id} /></div></> : <div className="panel"><h2>Listing details unavailable</h2></div>}</aside></div></main>;
}
