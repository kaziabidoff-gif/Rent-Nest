"use client";
import "leaflet/dist/leaflet.css";
import "./map.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import Link from "next/link";
import { coverImageUrl, formatLocation, getMapListings, searchLocations, type Listing, type LocationResult } from "../../lib/api";
import "../../components/listings/media.css";

const DHAKA: [number, number] = [23.8103, 90.4125];
const LOCATION_SEARCH_DEBOUNCE_MS = 400;
const LOCATION_SEARCH_MIN_LENGTH = 3;

type FlyTarget = { center: [number, number]; zoom: number };

function Viewport({ onChange }: { onChange: (bounds: L.LatLngBounds) => void }) {
  useMapEvents({ moveend: (event) => onChange(event.target.getBounds()) });
  return null;
}

/** Moves the map to the latest requested target (selected listing, chosen location, or device position). */
function FlyTo({ target }: { target: FlyTarget | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target.center, Math.max(map.getZoom(), target.zoom), { duration: 0.35 });
  }, [target, map]);
  return null;
}

const markerIcon = (selected: boolean) =>
  L.divIcon({ className: `price-marker ${selected ? "selected" : ""}`, html: `<span>৳</span>`, iconSize: [38, 38], iconAnchor: [19, 38] });

function hasCoordinates(listing: Listing): listing is Listing & { publicLatitude: number; publicLongitude: number } {
  return listing.publicLatitude !== null && listing.publicLongitude !== null;
}

export default function MapSearch() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bounds, setBounds] = useState<L.LatLngBounds | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [view, setView] = useState<"list" | "map">("list");
  const [location, setLocation] = useState("");
  // Text the user typed; kept separate from `location` so picking a result does not trigger another lookup.
  const [lookupQuery, setLookupQuery] = useState("");
  const [locationResults, setLocationResults] = useState<LocationResult[]>([]);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const cardRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const pendingAreaSearch = useRef(false);

  const load = useCallback(async (nextBounds?: L.LatLngBounds) => {
    setLoading(true);
    setError(false);
    try {
      const query = nextBounds
        ? `?north=${nextBounds.getNorth()}&south=${nextBounds.getSouth()}&east=${nextBounds.getEast()}&west=${nextBounds.getWest()}`
        : "";
      setListings(await getMapListings(query));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleBoundsChange = useCallback(
    (nextBounds: L.LatLngBounds) => {
      setBounds(nextBounds);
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

  useEffect(() => {
    // Initial load sets state only from async callbacks (loading already starts as true).
    getMapListings()
      .then(setListings)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
    navigator.geolocation?.getCurrentPosition(
      (position) => flyAndSearch([position.coords.latitude, position.coords.longitude], 13),
      () => undefined,
      { timeout: 5000 },
    );
  }, [load, flyAndSearch]);

  // Debounced, abortable location lookup so typing does not flood the geocoding provider.
  useEffect(() => {
    const query = lookupQuery.trim();
    if (query.length < LOCATION_SEARCH_MIN_LENGTH) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchLocations(query, controller.signal)
        .then((results) => {
          setLocationResults(results);
          setLocationNotice(results.length ? null : "No matching places found.");
        })
        .catch((searchError: unknown) => {
          if (controller.signal.aborted) return;
          setLocationResults([]);
          setLocationNotice(searchError instanceof Error ? "Location search is temporarily unavailable." : null);
        });
    }, LOCATION_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lookupQuery]);

  const visibleLocationResults = lookupQuery.trim().length >= LOCATION_SEARCH_MIN_LENGTH ? locationResults : [];


  function selectListing(listing: Listing) {
    setSelectedId(listing.id);
    if (hasCoordinates(listing)) setFlyTarget({ center: [Number(listing.publicLatitude), Number(listing.publicLongitude)], zoom: 14 });
  }

  function chooseLocation(result: LocationResult) {
    setLocation(result.label);
    setLookupQuery("");
    setLocationResults([]);
    setLocationNotice(null);
    setView("map");
    flyAndSearch([result.latitude, result.longitude], 14);
  }

  return (
    <section className="map-shell">
      <div className="map-toolbar">
        <input
          aria-label="Search location"
          value={location}
          onChange={(event) => {
            setLocation(event.target.value);
            setLookupQuery(event.target.value);
            setLocationNotice(null);
          }}
          placeholder="Search city, area or landmark"
        />
        {visibleLocationResults.length > 0 && (
          <div className="location-results">
            {visibleLocationResults.map((result) => (
              <button key={result.id} type="button" onClick={() => chooseLocation(result)}>
                {result.label}
              </button>
            ))}
          </div>
        )}
        <button className="toggle" onClick={() => setView(view === "list" ? "map" : "list")}>
          {view === "list" ? "Map view" : "List view"}
        </button>
        {locationNotice && <p className="map-notice">{locationNotice}</p>}
      </div>
      <div className="map-layout">
        <aside className={`map-results ${view === "map" ? "hidden-mobile" : ""}`}>
          <div className="result-head">
            <strong>{loading ? "Loading…" : `${listings.length} spaces`}</strong>
            <button className="button" onClick={() => void load(bounds ?? undefined)}>Refresh</button>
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
            <Link
              ref={(element) => {
                cardRefs.current[listing.id] = element;
              }}
              className={`map-card ${selectedId === listing.id ? "active" : ""}`}
              href={`/listings/${listing.id}`}
              key={listing.id}
              onClick={(event) => {
                if (window.innerWidth < 751) return;
                event.preventDefault();
                selectListing(listing);
              }}
            >
              {coverImageUrl(listing.media) && <img className="map-card-thumb" src={coverImageUrl(listing.media) ?? undefined} alt="" loading="lazy" />}
              <div style={{ flex: 1 }}>
                <strong>{listing.title}</strong>
                <span>{formatLocation(listing)}</span>
              </div>
              <b>৳{listing.price}</b>
            </Link>
          ))}
        </aside>
        <div className={`map-panel ${view === "list" ? "hidden-mobile" : ""}`}>
          <button className="search-area" type="button" onClick={() => void load(bounds ?? undefined)}>
            Search this area
          </button>
          <MapContainer center={DHAKA} zoom={12} scrollWheelZoom className="leaflet-map">
            <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <Viewport onChange={handleBoundsChange} />
            <FlyTo target={flyTarget} />
            {listings.filter(hasCoordinates).map((listing) => (
              <Marker
                key={listing.id}
                position={[Number(listing.publicLatitude), Number(listing.publicLongitude)]}
                icon={markerIcon(listing.id === selectedId)}
                eventHandlers={{
                  click: () => {
                    selectListing(listing);
                    cardRefs.current[listing.id]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  },
                }}
              >
                <Popup>
                  {coverImageUrl(listing.media) && <img className="map-popup-cover" src={coverImageUrl(listing.media) ?? undefined} alt={`Cover photo of ${listing.title}`} />}
                  <strong>{listing.title}</strong>
                  <br />৳{listing.price}
                  <br />
                  <Link href={`/listings/${listing.id}`}>View listing</Link>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </section>
  );
}
