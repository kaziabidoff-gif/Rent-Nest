"use client";
import "leaflet/dist/leaflet.css";
import "../map.css";
import "./map-explore.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import Link from "next/link";
import { coverImageUrl, formatLocation } from "@/features/listings/listing-format";
import { getListing } from "@/features/listings/listings.api";
import { getMapListings } from "../map.api";
import { type Listing } from "@/features/listings/listings.types";
import { searchLocations, type LocationResult } from "../map.api";
import {
  getNeighbourhoodCategories,
  type CategoryInfo,
} from "@/features/neighbourhood/neighbourhood.api";
import { FALLBACK_CATEGORIES } from "./facilities/category-icons";
import { FacilityControls } from "./facilities/facility-controls";
import { FacilityLayer } from "./facilities/facility-layer";
import { NeighbourhoodSummary } from "./facilities/neighbourhood-summary";
import { useFacilities } from "./facilities/use-facilities";
import "@/features/media/components/media.css";
import { RadiusCircle } from "../components/base-map";
import { DHAKA, NEARBY_RADIUS_M } from "../components/geo";
import { pinLabel, pricePinIcon } from "../components/price-pin";
import {
  LOCATION_SEARCH_DEBOUNCE_MS,
  LOCATION_SEARCH_MIN_LENGTH,
  type FlyTarget,
  Viewport,
  FlyTo,
  hasCoordinates,
} from "./map-search-parts";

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
  const [zoom, setZoom] = useState(12);
  const [categories, setCategories] = useState<CategoryInfo[]>(FALLBACK_CATEGORIES);
  const [enabled, setEnabled] = useState<Set<string>>(
    () => new Set(FALLBACK_CATEGORIES.map((category) => category.id)),
  );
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

  useEffect(() => {
    // Initial load sets state only from async callbacks (loading already starts as true).
    const params = new URLSearchParams(window.location.search);
    const deepLinkId = params.get("listing");
    const urlLat =
      Number.isFinite(Number(params.get("lat"))) && params.has("lat")
        ? Number(params.get("lat"))
        : null;
    const urlLng =
      Number.isFinite(Number(params.get("lng"))) && params.has("lng")
        ? Number(params.get("lng"))
        : null;
    getMapListings()
      .then(setListings)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
    if (deepLinkId) {
      // /map?listing=<id>: select that listing, fly to it and open its 1 km area.
      getListing(deepLinkId)
        .then((found) => {
          if (!found) return;
          setListings((current) =>
            current.some((item) => item.id === found.id) ? current : [found, ...current],
          );
          setSelectedId(found.id);
          setView("map");
          if (hasCoordinates(found))
            setFlyTarget({
              center: [Number(found.publicLatitude), Number(found.publicLongitude)],
              zoom: 15,
            });
        })
        .catch(() => undefined);
    } else if (urlLat !== null && urlLng !== null) {
      // /map?lat=…&lng=… (from "Open full map" on a dashboard): start at that position.
      setTimeout(() => flyAndSearch([urlLat, urlLng], 14), 0);
    } else {
      navigator.geolocation?.getCurrentPosition(
        (position) => flyAndSearch([position.coords.latitude, position.coords.longitude], 13),
        () => undefined,
        { timeout: 5000 },
      );
    }
  }, [load, flyAndSearch]);

  // The category list comes from the API so new categories need no web release; the static list covers first paint.
  useEffect(() => {
    const controller = new AbortController();
    getNeighbourhoodCategories(controller.signal)
      .then((list) => {
        setCategories(list);
        setEnabled(
          (current) =>
            new Set(
              list
                .filter(
                  (category) =>
                    category.defaultEnabled &&
                    (current.has(category.id) ||
                      !FALLBACK_CATEGORIES.some((f) => f.id === category.id)),
                )
                .map((category) => category.id),
            ),
        );
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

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
          setLocationNotice(
            searchError instanceof Error ? "Location search is temporarily unavailable." : null,
          );
        });
    }, LOCATION_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lookupQuery]);

  const selectedListing = listings.find((listing) => listing.id === selectedId) ?? null;
  const origin =
    selectedListing && hasCoordinates(selectedListing)
      ? {
          latitude: Number(selectedListing.publicLatitude),
          longitude: Number(selectedListing.publicLongitude),
        }
      : null;
  const viewBounds = bounds
    ? {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      }
    : null;
  const facilities = useFacilities({ bounds: viewBounds, zoom, enabled, origin });

  function toggleCategory(id: string) {
    setEnabled((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const visibleLocationResults =
    lookupQuery.trim().length >= LOCATION_SEARCH_MIN_LENGTH ? locationResults : [];

  function selectListing(listing: Listing) {
    setSelectedId(listing.id);
    if (hasCoordinates(listing))
      setFlyTarget({
        center: [Number(listing.publicLatitude), Number(listing.publicLongitude)],
        zoom: 14,
      });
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
              {coverImageUrl(listing.media) && (
                <img
                  className="map-card-thumb"
                  src={coverImageUrl(listing.media) ?? undefined}
                  alt=""
                  loading="lazy"
                />
              )}
              <div style={{ flex: 1 }}>
                <strong>{listing.title}</strong>
                <span>{formatLocation(listing)}</span>
              </div>
              <b>৳{listing.price}</b>
            </Link>
          ))}
        </aside>
        <div className={`map-panel ${view === "list" ? "hidden-mobile" : ""}`}>
          <FacilityControls
            categories={categories}
            enabled={enabled}
            onToggle={toggleCategory}
            onSetAll={(on) =>
              setEnabled(on ? new Set(categories.map((category) => category.id)) : new Set())
            }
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
              <Marker
                key={listing.id}
                position={[Number(listing.publicLatitude), Number(listing.publicLongitude)]}
                icon={pricePinIcon(listing, listing.id === selectedId)}
                title={pinLabel(listing)}
                eventHandlers={{
                  click: () => {
                    selectListing(listing);
                    cardRefs.current[listing.id]?.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                    });
                  },
                }}
              >
                <Popup>
                  {coverImageUrl(listing.media) && (
                    <img
                      className="map-popup-cover"
                      src={coverImageUrl(listing.media) ?? undefined}
                      alt={`Cover photo of ${listing.title}`}
                    />
                  )}
                  <strong>{listing.title}</strong>
                  <br />৳{listing.price}
                  <br />
                  <NeighbourhoodSummary listingId={listing.id} />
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
