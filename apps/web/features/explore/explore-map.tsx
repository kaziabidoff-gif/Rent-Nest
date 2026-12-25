"use client";

import "leaflet/dist/leaflet.css";
import "../map/map.css";
import L from "leaflet";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from "react";
import {
  AttributionControl,
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { type Listing } from "../listings/listings.types";
import { UserDot } from "../map/components/base-map";
import { NEARBY_RADIUS_M } from "../map/components/geo";
import { pinLabel, placePinIcon, pricePinIcon } from "../map/components/price-pin";
import { FacilityControls } from "../map/explore/facilities/facility-controls";
import { FacilityLayer } from "../map/explore/facilities/facility-layer";
import { useFacilities } from "../map/explore/facilities/use-facilities";
import { Viewport, type FlyTarget } from "../map/explore/map-search-parts";
import { useMapCategories } from "../map/explore/use-map-categories";
import { pointOf, type Point } from "./explore-items";
import { pinPrice } from "./explore-labels";
import { DEFAULT_POINT } from "./nearest-area";

type MapProps = {
  listings: Listing[];
  selectedId: string | null;
  /** The pin drawn as chosen. The map only moves for `selectedId`. */
  litId: string | null;
  origin: Point | null;
  flyTarget: FlyTarget | null;
  layersOpen: boolean;
  wide: boolean;
  workplace: { name: string; lat: number; lng: number } | null;
  onSelect: (listing: Listing) => void;
  onMoved: (bounds: L.LatLngBounds) => void;
  /** A tap on the map itself, not on a pin or a button. */
  onTap: () => void;
  handle: Ref<MapHandle>;
};

const ZOOM = 14.5;

export type MapHandle = {
  /** The part of the map a person can see. `coveredFrom` is where a panel over it starts, in window pixels. */
  visibleArea: (coveredFrom: number | null) => L.LatLngBounds;
};

/** How far down the map a place is shown, so it sits clear of the pill above and the panel below. */
function restingHeight(wide: boolean, selected: boolean): number {
  if (wide) return 242;
  return selected ? 310 : 222;
}

/** On a computer, how far the person moves left to leave room for the work place pin. */
const WORK_SHIFT = 75;

/** The map centre that puts `point` in the middle across, `down` pixels from the top. */
function centreFor(map: L.Map, point: L.LatLngExpression, zoom: number, down: number, left = 0) {
  const size = map.getSize();
  const shift = L.point(left, size.y / 2 - down);
  return map.unproject(map.project(point, zoom).add(shift), zoom);
}

/** Starts around the person (or Dhanmondi), then follows whatever the page asks to see. */
function Camera({
  origin,
  flyTarget,
  selected,
  wide,
  atWork,
}: {
  origin: Point | null;
  flyTarget: FlyTarget | null;
  selected: boolean;
  wide: boolean;
  /** A work place is pinned. */
  atWork: boolean;
}) {
  const map = useMap();
  const start = origin ?? DEFAULT_POINT;

  useEffect(() => {
    const point = L.latLng(start.lat, start.lng);
    const left = wide && atWork ? WORK_SHIFT : 0;
    const centre = centreFor(map, point, ZOOM, restingHeight(wide, false), left);
    map.setView(centre, ZOOM, { animate: false });
  }, [map, start.lat, start.lng, wide, atWork]);

  useEffect(() => {
    if (!flyTarget) return;
    const down = restingHeight(wide, selected);
    const zoom = Math.max(map.getZoom(), flyTarget.zoom);
    map.flyTo(centreFor(map, flyTarget.center, zoom, down), zoom, { duration: 0.35 });
  }, [map, flyTarget, selected, wide]);

  return null;
}

function Taps({ onTap }: { onTap: () => void }) {
  useMapEvents({ click: onTap });
  return null;
}

/**
 * Leaflet is told when the map's own box changes size. That moves the map, so `resizing` is up
 * meanwhile: it is not the person looking somewhere else.
 */
function FollowSize({ resizing }: { resizing: RefObject<boolean> }) {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      resizing.current = true;
      map.invalidateSize();
      resizing.current = false;
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, resizing]);
  return null;
}

function VisibleArea({ handle }: { handle: Ref<MapHandle> }) {
  const map = useMap();
  useImperativeHandle(
    handle,
    () => ({
      visibleArea(coveredFrom) {
        const size = map.getSize();
        const top = map.getContainer().getBoundingClientRect().top;
        const height = coveredFrom === null ? size.y : Math.min(size.y, coveredFrom - top);
        return L.latLngBounds(
          map.containerPointToLatLng([0, Math.max(1, height)]),
          map.containerPointToLatLng([size.x, 0]),
        );
      },
    }),
    [map],
  );
  return null;
}

export default function ExploreMap({
  listings,
  selectedId,
  litId,
  origin,
  flyTarget,
  layersOpen,
  wide,
  workplace,
  onSelect,
  onMoved,
  onTap,
  handle,
}: MapProps) {
  const { t, lang } = useT();
  const [view, setView] = useState<{ bounds: L.LatLngBounds; zoom: number } | null>(null);
  const { categories, enabled, toggleCategory, setAll } = useMapCategories();
  const selected = listings.find((listing) => listing.id === selectedId);
  const selectedPoint = selected ? pointOf(selected) : null;
  // The map stays clear until someone opens the places panel; what they picked then stays on.
  const [placesWanted, setPlacesWanted] = useState(false);
  if (layersOpen && !placesWanted) setPlacesWanted(true);
  const resizing = useRef(false);
  // Must stay the same function between renders, or the map would report its view on every render.
  const reportView = useCallback(
    (nextBounds: L.LatLngBounds, zoom: number) => {
      setView({ bounds: nextBounds, zoom });
      if (!resizing.current) onMoved(nextBounds);
    },
    [onMoved],
  );

  const bounds = view?.bounds;
  const facilities = useFacilities({
    bounds: bounds
      ? {
          north: bounds.getNorth(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          west: bounds.getWest(),
        }
      : null,
    zoom: view?.zoom ?? 12,
    enabled: placesWanted ? enabled : EMPTY,
    origin: selectedPoint ? { latitude: selectedPoint.lat, longitude: selectedPoint.lng } : null,
  });

  return (
    <>
      <MapContainer
        center={[DEFAULT_POINT.lat, DEFAULT_POINT.lng]}
        zoom={ZOOM}
        zoomSnap={0.5}
        scrollWheelZoom
        zoomControl={false}
        trackResize={false}
        attributionControl={false}
        className="explore-leaflet"
      >
        <AttributionControl position={wide ? "bottomleft" : "bottomright"} prefix={false} />
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Viewport onChange={reportView} />
        <Taps onTap={onTap} />
        <FollowSize resizing={resizing} />
        <VisibleArea handle={handle} />
        <Camera
          origin={origin}
          flyTarget={flyTarget}
          selected={Boolean(selected)}
          wide={wide}
          atWork={Boolean(workplace)}
        />
        {origin && (
          <>
            <Circle
              center={[origin.lat, origin.lng]}
              radius={NEARBY_RADIUS_M}
              className="explore-ring"
              weight={1.5}
              dashArray="5 4"
              interactive={false}
            />
            <Marker
              // On the ring, up and to the right of the person: 600 m east and 800 m north.
              position={[origin.lat + 0.8 / 111, origin.lng + 0.6 / 101.8]}
              interactive={false}
              keyboard={false}
              icon={L.divIcon({
                className: "pin-wrap",
                html: `<span class="distance-badge">${t("explore.km", { n: formatNumber(lang, 1) })}</span>`,
                iconSize: [0, 0],
              })}
            />
            <UserDot position={[origin.lat, origin.lng]} />
          </>
        )}
        {workplace && (
          <Marker
            position={[workplace.lat, workplace.lng]}
            interactive={false}
            keyboard={false}
            icon={placePinIcon(workplace.name)}
          />
        )}
        <FacilityLayer items={facilities.items} categories={categories} listingId={selectedId} />
        {listings.map((listing) => {
          const point = pointOf(listing);
          if (!point) return null;
          const price = pinPrice(listing.price, lang);
          return (
            <Marker
              key={listing.id}
              position={[point.lat, point.lng]}
              icon={pricePinIcon(listing, listing.id === litId, price)}
              title={pinLabel(listing, price)}
              zIndexOffset={listing.id === litId ? 1000 : 0}
              eventHandlers={{ click: () => onSelect(listing) }}
            />
          );
        })}
      </MapContainer>
      {layersOpen && (
        <div className="explore-layers glass-strong" role="group" aria-label={t("explore.places")}>
          <FacilityControls
            categories={categories}
            enabled={enabled}
            onToggle={toggleCategory}
            onSetAll={setAll}
            zoom={view?.zoom ?? 12}
            loading={facilities.loading}
            message={facilities.message}
            stale={facilities.stale}
            truncated={facilities.truncated}
            loaded={facilities.loaded}
            count={facilities.items.length}
            onRetry={facilities.retry}
          />
        </div>
      )}
    </>
  );
}

const EMPTY = new Set<string>();
