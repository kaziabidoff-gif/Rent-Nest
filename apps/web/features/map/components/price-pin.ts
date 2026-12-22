import L from "leaflet";
import type { Listing } from "../../listings/api";
import { iconSvg, type IconName } from "../../../shared/ui/icons/icon-paths";
import { shortPrice } from "../../listings/listing-format";
import "./map-pins.css";

/** One icon per kind of place, matching the discovery tiles: home, experience, stay, venue. */
export function pinGlyph(listing: Pick<Listing, "listingType" | "shortTermDetails">): IconName {
  if (listing.listingType === "LONG_TERM") return "home";
  if (listing.listingType === "EXPERIENCE") return "spark";
  const category = listing.shortTermDetails?.category;
  return category === "SHORT_STAY_FLAT" || category === "RESORT" ? "stay" : "venue";
}

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char);

/** Pill pin: type icon + short price. White/Forest normally, Forest/White when selected. */
export function pricePinIcon(listing: Listing, selected: boolean) {
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin${selected ? " is-selected" : ""}"><i aria-hidden="true">${iconSvg(pinGlyph(listing), 15)}</i>${escapeHtml(shortPrice(listing))}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Text for the marker's accessible name. */
export function pinLabel(listing: Listing) {
  return `${listing.title}, ${shortPrice(listing)}`;
}
