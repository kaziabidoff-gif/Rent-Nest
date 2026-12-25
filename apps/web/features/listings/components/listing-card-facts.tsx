import { Icon, type IconName } from "@/shared/ui/icons/icon";
import { type Listing } from "../listings.types";
import { formatMinutes } from "../listing-format";

type Fact = { icon: IconName; text: string };

/** Up to three quick facts for a card: beds, baths and area for homes; guests and booking mode for short-term places; length and group size for experiences. */
export function listingFacts(listing: Listing): Fact[] {
  const facts: Fact[] = [];
  const long = listing.longTermDetails;
  const short = listing.shortTermDetails;
  if (long) {
    if (long.bedrooms !== null) facts.push({ icon: "bed", text: `${long.bedrooms} bd` });
    if (long.bathrooms !== null) facts.push({ icon: "bath", text: `${long.bathrooms} ba` });
    if (long.floorAreaSqft !== null)
      facts.push({ icon: "area", text: `${long.floorAreaSqft.toLocaleString("en-US")} sqft` });
  }
  if (short) {
    facts.push({ icon: "users", text: `${short.capacity}` });
    if (short.instantBooking) facts.push({ icon: "check", text: "Instant" });
  }
  if (listing.experienceDetails) {
    facts.push({ icon: "clock", text: formatMinutes(listing.experienceDetails.durationMinutes) });
    facts.push({ icon: "users", text: `${listing.experienceDetails.maxGuests}` });
  }
  return facts.slice(0, 3);
}

export function ListingCardFacts({ listing }: { listing: Listing }) {
  const facts = listingFacts(listing);
  if (facts.length === 0) return null;
  return (
    <ul className="card-facts">
      {facts.map((fact) => (
        <li key={fact.icon}>
          <Icon name={fact.icon} size={15} />
          {fact.text}
        </li>
      ))}
    </ul>
  );
}
