"use client";
import { useMemo } from "react";
import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import Link from "next/link";
import {
  formatDistance,
  formatWalk,
  placeName,
  secondaryName,
  type CategoryInfo,
  type Facility,
} from "@/features/neighbourhood/neighbourhood.api";
import { glyphFor } from "./category-icons";

const iconCache = new Map<string, L.DivIcon>();
function facilityIcon(category: string) {
  let icon = iconCache.get(category);
  if (!icon) {
    icon = L.divIcon({
      className: "facility-marker",
      html: `<span>${glyphFor(category)}</span>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    iconCache.set(category, icon);
  }
  return icon;
}

export function FacilityLayer({
  items,
  categories,
  listingId,
}: {
  items: Facility[];
  categories: CategoryInfo[];
  listingId: string | null;
}) {
  const labels = useMemo(
    () => new Map(categories.map((category) => [category.id, category.label])),
    [categories],
  );
  return (
    // Separate group from the listing markers, so listings are never clustered with places. Clusters split at zoom 16.
    <MarkerClusterGroup
      chunkedLoading
      disableClusteringAtZoom={16}
      maxClusterRadius={50}
      showCoverageOnHover={false}
    >
      {items.map((item) => {
        const name = placeName(item);
        const secondary = secondaryName(item);
        const label = labels.get(item.category) ?? item.category;
        return (
          <Marker
            key={item.id}
            position={[item.latitude, item.longitude]}
            icon={facilityIcon(item.category)}
            title={`${name} (${label})`}
            zIndexOffset={-100}
          >
            <Popup>
              <strong>{name}</strong>
              {secondary && (
                <>
                  <br />
                  {secondary}
                </>
              )}
              <br />
              {label} · {item.subtypeLabel}
              {item.address && (
                <>
                  <br />
                  {item.address}
                </>
              )}
              {item.distanceMeters !== null && item.walkingMinutes !== null && (
                <>
                  <br />
                  {formatDistance(item.distanceMeters)} · {formatWalk(item.walkingMinutes)}
                </>
              )}
              {listingId && item.distanceMeters !== null && (
                <>
                  <br />
                  <Link href={`/listings/${listingId}#neighbourhood`}>Neighbourhood details</Link>
                </>
              )}
              <br />
              <small>Source: OpenStreetMap</small>
            </Popup>
          </Marker>
        );
      })}
    </MarkerClusterGroup>
  );
}
