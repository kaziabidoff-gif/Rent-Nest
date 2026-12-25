"use client";
import "leaflet/dist/leaflet.css";
import "../map.css";
import "./map-explore.css";
import { useCallback, useRef, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import L from "leaflet";
import { type Listing } from "@/features/listings/listings.types";
import type { LocationResult } from "../map.api";
import { FacilityControls } from "./facilities/facility-controls";
import { FacilityLayer } from "./facilities/facility-layer";
import { useFacilities } from "./facilities/use-facilities";
import "@/features/media/components/media.css";
import { RadiusCircle } from "../components/base-map";
import { DHAKA, NEARBY_RADIUS_M } from "../components/geo";
import { MapListingMarker } from "./map-listing-marker";
import { MapResultCard } from "./map-result-card";
import { type FlyTarget, Viewport, FlyTo, hasCoordinates } from "./map-search-parts";
import { useLocationSearch } from "./use-location-search";
import { useMapCategories } from "./use-map-categories";
import { useMapListings } from "./use-map-listings";
import { useMapStart } from "./use-map-start";

function positionOf(listing: Listing | null) {
  if (!listing || !hasCoordinates(listing)) return null;
  return {
    latitude: Number(listing.publicLatitude),
    longitude: Number(listing.publicLongitude),
  };
}

/** `filters` is the search page's query string, so the map shows what the list would. */
export default function MapSearch({ filters }: { filters: string }) {
  const { listings, setListings, loading, setLoading, error, setError, load } =
    useMapListings(filters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bounds, setBounds] = useState<L.LatLngBounds | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [zoom, setZoom] = useState(12);
  const cardRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const pendingAreaSearch = useRef(false);
  const search = useLocationSearch();
  const { categories, enabled, toggleCategory, setAll } = useMapCategories();

  const handleBoundsChange = useCallback(
    (nextBounds: L.LatLngBounds, nextZoom: number) => {
      setBounds(nextBounds);
      setZoom(nextZoom);
      if (pendingAreaSearch.current) {
        pendingAreaSearch.current = false;
        void load(nextBounds);
      }
    },
    [load],
  );

  const flyAndSearch = useCallback((center: [number, number], zoom: number) => {
    pendingAreaSearch.current = true;
    setFlyTarget({ center, zoom });
  }, []);

  const openListing = useCallback((id: string) => {
    setSelectedId(id);
    setView("map");
  }, []);
  useMapStart({
    filters,
    setListings,
    setLoading,
    setError,
    onOpenListing: openListing,
    onFocus: setFlyTarget,
    flyAndSearch,
  });

  const selectedListing = listings.find((listing) => listing.id === selectedId) ?? null;
  const origin = positionOf(selectedListing);
  const viewBounds = bounds
    ? {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      }
    : null;
  const facilities = useFacilities({ bounds: viewBounds, zoom, enabled, origin });

  function selectListing(listing: Listing) {
    setSelectedId(listing.id);
    const position = positionOf(listing);
    if (position) setFlyTarget({ center: [position.latitude, position.longitude], zoom: 14 });
  }

  function clickPin(listing: Listing) {
    selectListing(listing);
    cardRefs.current[listing.id]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function chooseLocation(result: LocationResult) {
    search.choose(result);
    setView("map");
    flyAndSearch([result.latitude, result.longitude], 14);
  }

  return (
    <section className="map-shell">
      <div className="map-toolbar">
        <input
          aria-label="Search location"
          value={search.location}
          onChange={(event) => search.type(event.target.value)}
          placeholder="Search city, area or landmark"
        />
        {search.results.length > 0 && (
          <div className="location-results">
            {search.results.map((result) => (
              <button key={result.id} type="button" onClick={() => chooseLocation(result)}>
                {result.label}
              </button>
            ))}
          </div>
        )}
        <button className="toggle" onClick={() => setView(view === "list" ? "map" : "list")}>
          {view === "list" ? "Map view" : "List view"}
        </button>
        {search.notice && <p className="map-notice">{search.notice}</p>}
      </div>
      <div className="map-layout">
        <aside className={`map-results ${view === "map" ? "hidden-mobile" : ""}`}>
          <div className="result-head">
            <strong>{loading ? "Loading…" : `${listings.length} spaces`}</strong>
            <button className="button" onClick={() => void load(bounds ?? undefined)}>
              Refresh
            </button>
          </div>
          {error && (
            <div className="panel">
              <p>We could not load listings.</p>
              <button onClick={() => void load(bounds ?? undefined)}>Try again</button>
            </div>
          )}
          {!loading && !error && listings.length === 0 && (
            <div className="panel">
              <p>No mappable spaces match this area.</p>
            </div>
          )}
          {listings.map((listing) => (
            <MapResultCard
              key={listing.id}
              listing={listing}
              selected={selectedId === listing.id}
              cardRef={(element) => {
                cardRefs.current[listing.id] = element;
              }}
              onSelect={() => selectListing(listing)}
            />
          ))}
        </aside>
        <div className={`map-panel ${view === "list" ? "hidden-mobile" : ""}`}>
          <FacilityControls
            categories={categories}
            enabled={enabled}
            onToggle={toggleCategory}
            onSetAll={setAll}
            zoom={zoom}
            loading={facilities.loading}
            message={facilities.message}
            stale={facilities.stale}
            truncated={facilities.truncated}
            loaded={facilities.loaded}
            count={facilities.items.length}
            onRetry={facilities.retry}
          />
          <button
            className="search-area"
            type="button"
            onClick={() => void load(bounds ?? undefined)}
          >
            Search this area
          </button>
          <MapContainer center={DHAKA} zoom={12} scrollWheelZoom className="leaflet-map">
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Viewport onChange={handleBoundsChange} />
            <FlyTo target={flyTarget} />
            {origin && (
              <RadiusCircle center={[origin.latitude, origin.longitude]} radius={NEARBY_RADIUS_M} />
            )}
            <FacilityLayer
              items={facilities.items}
              categories={categories}
              listingId={selectedId}
            />
            {listings.filter(hasCoordinates).map((listing) => (
              <MapListingMarker
                key={listing.id}
                listing={listing}
                selected={listing.id === selectedId}
                onClick={() => clickPin(listing)}
              />
            ))}
          </MapContainer>
        </div>
      </div>
    </section>
  );
}
