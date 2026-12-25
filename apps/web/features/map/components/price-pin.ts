import L from "leaflet";
import { type Listing } from "@/features/listings/listings.types";
import { iconSvg } from "@/shared/ui/icons/icon-paths";
import { shortPrice } from "@/features/listings/listing-format";
import { pinGlyph } from "./pin-glyph";
import "./map-pins.css";

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char,
  );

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
