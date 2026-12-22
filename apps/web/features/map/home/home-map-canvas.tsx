"use client";

import L from "leaflet";
import { useCallback, useEffect, useMemo } from "react";
import { Marker, useMap, useMapEvents } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { useT } from "../../../shared/i18n/provider";
import type { Listing } from "../../listings/api";
import { BaseMap, UserDot } from "../components/base-map";
import { pinLabel, pricePinIcon } from "../components/price-pin";
import { hasCoordinates } from "../explore/map-search-parts";
import type { MapBox } from "./home-map-query";

/** Where the map should go next; a new object moves it again even when the place is the same. */
export type MapTarget = { box: MapBox };

function Move({ target }: { target: MapTarget }) {
  const map = useMap();
  useEffect(() => {
    const { north, south, east, west } = target.box;
    map.fitBounds([[south, west], [north, east]], { animate: false });
  }, [map, target]);
  return null;
}

function ReportBox({ onChange, onEmptyClick }: { onChange: (box: MapBox) => void; onEmptyClick: () => void }) {
  const map = useMap();
  const report = useCallback(() => {
    const bounds = map.getBounds();
    onChange({ north: bounds.getNorth(), south: bounds.getSouth(), east: bounds.getEast(), west: bounds.getWest() });
  }, [map, onChange]);
  // One lasting handler object: a new one per render is detached just while Move is moving the map, and that move is missed.
  useMapEvents(useMemo(() => ({ moveend: report, click: onEmptyClick }), [report, onEmptyClick]));
  useEffect(report, [report]);
  return null;
}

type Props = {
  listings: Listing[];
  selectedId: string | null;
  target: MapTarget;
  position: [number, number] | null;
  onSelect: (id: string | null) => void;
  onBox: (box: MapBox) => void;
};

/** The map itself, loaded in the browser only. Pins that would overlap are grouped into one count; choosing a pin marks its card in the list. */
export default function HomeMapCanvas({ listings, selectedId, target, position, onSelect, onBox }: Props) {
  const { t } = useT();
  const clear = useCallback(() => onSelect(null), [onSelect]);
  const groupIcon = useCallback((cluster: { getChildCount: () => number }) => {
    const count = cluster.getChildCount();
    return L.divIcon({ className: "pin-wrap", html: `<span class="pin-group" role="img" aria-label="${t("home.map.group", { count })}">${count}</span>`, iconSize: [46, 46], iconAnchor: [23, 23] });
  }, [t]);

  return (
    <BaseMap className="leaflet-map home-leaflet" scrollWheelZoom={false}>
      <Move target={target} />
      <ReportBox onChange={onBox} onEmptyClick={clear} />
      {position && <UserDot position={position} />}
      <MarkerClusterGroup maxClusterRadius={56} showCoverageOnHover={false} iconCreateFunction={groupIcon}>
        {listings.filter(hasCoordinates).map((listing) => (
          <Marker key={listing.id} position={[Number(listing.publicLatitude), Number(listing.publicLongitude)]} icon={pricePinIcon(listing, listing.id === selectedId)} title={pinLabel(listing)}
            eventHandlers={{ click: () => onSelect(listing.id) }} />
        ))}
      </MarkerClusterGroup>
    </BaseMap>
  );
}
