import L from "leaflet";
import { type Listing } from "@/features/listings/listings.types";
import { shortPrice } from "@/features/listings/listing-format";
import { symbolPath, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import "./map-pins.css";

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char,
  );

const PIN_KINDS: Record<Listing["listingType"], SymbolName> = {
  EXPERIENCE: "experience",
  SHORT_TERM: "stay",
  LONG_TERM: "rent",
};

const icon = (name: SymbolName) =>
  `<svg viewBox="0 -960 960 960" width="16" height="16" fill="currentColor"><path d="${symbolPath(name)}"/></svg>`;

/** Pill pin: the kind's colour and icon, then the short price. Filled when selected. */
export function pricePinIcon(listing: Listing, selected: boolean, price = shortPrice(listing)) {
  const kind = PIN_KINDS[listing.listingType];
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin kind-${kind}${selected ? " is-selected" : ""}"><i aria-hidden="true">${icon(kind)}</i>${escapeHtml(price)}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** The dark label marking the work or school a journey is measured to. */
export function placePinIcon(name: string) {
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="work-pin">${icon("work")}${escapeHtml(name)}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Text for the marker's accessible name. */
export function pinLabel(listing: Listing, price = shortPrice(listing)) {
  return `${listing.title}, ${price}`;
}
