"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";

function Track({
  target,
  onCenter,
}: {
  target: [number, number];
  onCenter: (c: [number, number]) => void;
}) {
  const map = useMap();
  useEffect(() => {
    map.setView(target, 16, { animate: false });
    onCenter(target);
  }, [map, target, onCenter]);
  useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onCenter([c.lat, c.lng]);
    },
  });
  return null;
}

export default function LocationPickerMap({
  target,
  onCenter,
}: {
  target: [number, number];
  onCenter: (c: [number, number]) => void;
}) {
  return (
    <div className="picker-map">
      <MapContainer center={target} zoom={16} scrollWheelZoom className="picker-leaflet">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Track target={target} onCenter={onCenter} />
      </MapContainer>
      <span className="picker-pin" aria-hidden="true" />
    </div>
  );
}
