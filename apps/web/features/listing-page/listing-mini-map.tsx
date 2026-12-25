"use client";

import "leaflet/dist/leaflet.css";
import { AttributionControl, Circle, MapContainer, TileLayer } from "react-leaflet";

/** A still map of the area. The circle is deliberately wide: the public position is only approximate. */
export default function ListingMiniMap({ lat, lng }: { lat: number; lng: number }) {
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={15}
      zoomControl={false}
      dragging={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      touchZoom={false}
      boxZoom={false}
      keyboard={false}
      className="listing-mini-map"
      attributionControl={false}
    >
      <AttributionControl prefix={false} />
      <TileLayer
        attribution="&copy; OpenStreetMap"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Circle center={[lat, lng]} radius={220} className="listing-ring" interactive={false} />
    </MapContainer>
  );
}
