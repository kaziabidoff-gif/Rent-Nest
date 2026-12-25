"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import { DHAKA } from "./geo";
import "./map-pins.css";

/** Map container with OpenStreetMap tiles and attribution. Everything else is passed as children. */
export function BaseMap({
  children,
  className = "leaflet-map",
  scrollWheelZoom = true,
}: {
  children?: React.ReactNode;
  className?: string;
  scrollWheelZoom?: boolean;
}) {
  return (
    <MapContainer center={DHAKA} zoom={12} scrollWheelZoom={scrollWheelZoom} className={className}>
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <InvalidateOnResize />
      {children}
    </MapContainer>
  );
}

/** The 1 km circle: a dashed line and a faint fill, coloured by the theme. */
export function RadiusCircle({ center, radius }: { center: [number, number]; radius: number }) {
  return (
    <Circle
      center={center}
      radius={radius}
      pathOptions={{ className: "radius-circle", weight: 1.5, dashArray: "5 5" }}
    />
  );
}

/** Small Forest dot at the user's own position. */
export function UserDot({ position }: { position: [number, number] }) {
  return (
    <Marker
      position={position}
      interactive={false}
      keyboard={false}
      icon={L.divIcon({
        className: "pin-wrap",
        html: '<span class="user-dot"></span>',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      })}
    />
  );
}

/** Re-measures the map when its box changes size (the dashboard map can be expanded), so tiles never stay cropped. */
export function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/** Fits the map to the circle whenever its centre changes. */
export function FitCircle({ center, radius }: { center: [number, number]; radius: number }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(L.latLng(center).toBounds(radius * 2), { animate: false });
  }, [map, center, radius]);
  return null;
}
