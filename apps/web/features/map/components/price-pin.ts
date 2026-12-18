import L from "leaflet";
import type { Listing } from "../../listings/api";
import { shortPrice } from "../../listings/listing-format";
import "./map-pins.css";

/** One glyph per kind of place, matching the discovery tiles: home, stay, venue. */
export function pinGlyph(listing: Pick<Listing, "listingType" | "shortTermDetails">): string {
  if (listing.listingType === "LONG_TERM") return "⌂";
  const category = listing.shortTermDetails?.category;
  return category === "SHORT_STAY_FLAT" || category === "RESORT" ? "▣" : "◇";
}

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char);

/** Pill pin: type icon + short price. White/Forest normally, Forest/White when selected. */
export function pricePinIcon(listing: Listing, selected: boolean) {
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin${selected ? " is-selected" : ""}"><i aria-hidden="true">${pinGlyph(listing)}</i>${escapeHtml(shortPrice(listing))}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Text for the marker's accessible name. */
export function pinLabel(listing: Listing) {
  return `${listing.title}, ${shortPrice(listing)}`;
}
