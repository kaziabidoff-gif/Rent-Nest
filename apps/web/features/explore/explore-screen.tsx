"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { formatNumber, getDictionary } from "@/shared/i18n";
import { IconButton } from "@/shared/ui/button/icon-button";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { DragSheet } from "@/shared/ui/sheet/drag-sheet";
import { type SheetStop } from "@/shared/ui/sheet/sheet-stops";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui/states/states";
import { openAssistant } from "../chatbot/open-assistant";
import { getListing } from "../listings/listings.api";
import { type Amenity, type Listing } from "../listings/listings.types";
import { getMapListings } from "../map/map.api";
import { type FlyTarget } from "../map/explore/map-search-parts";
import { type Commute } from "../search/listing-search";
import { HostSwitch } from "../shell/host-switch";
import { useAppUser, useUnreadCount } from "../shell/use-app-user";
import { areaQuery } from "./explore-area";
import { ExploreCover, KIND_ICONS } from "./explore-card";
import { ExploreFilters, travelKey } from "./explore-filters";
import {
  applyTravelTime,
  countByKind,
  kindOf,
  pointOf,
  sortListings,
  isTrip,
  withinDistance,
  type KindFilter,
  type Sort,
} from "./explore-items";
import { factLine, KIND_NAMES, priceLabel, whenLine } from "./explore-labels";
import type { MapHandle } from "./explore-map";
import { ExplorePlaceSearch, type Origin } from "./explore-place-search";
import { exploreHref, MODE_NAMES, readDistance, readMinutes } from "./explore-query";
import { ExploreSections } from "./explore-sections";
import { QUICK_PLACES, TripBar, type TravelDraft } from "./explore-travel";
import { DEFAULT_POINT, nearestArea } from "./nearest-area";
import { useTravelTimes } from "./use-travel-times";
import { useWideScreen } from "./use-wide-screen";
import "./explore.css";

const ExploreMap = dynamic(() => import("./explore-map"), {
  ssr: false,
  loading: () => <div className="explore-map-loading" />,
});

const KINDS = ["experience", "stay", "rent"] as const;
const KIND_TITLES = {
  experience: "explore.experiences",
  stay: "explore.stays",
  rent: "explore.rent",
} as const;
const SORT_TITLES = {
  nearest: "explore.sort.nearest",
  price_asc: "explore.sort.priceAsc",
  rating: "explore.sort.rating",
} as const;
const TYPE_KINDS: Record<string, KindFilter> = {
  EXPERIENCE: "experience",
  SHORT_TERM: "stay",
  LONG_TERM: "rent",
};
const KIND_TYPES: Record<KindFilter, string> = {
  all: "",
  experience: "EXPERIENCE",
  stay: "SHORT_TERM",
  rent: "LONG_TERM",
};
/** Filters that hide places, as opposed to the kind tiles and the order. */
const FILTER_KEYS = [
  "commute",
  "maxPrice",
  "minPrice",
  "within",
  "category",
  "amenities",
  "minCapacity",
  "bedrooms",
];

type ScreenProps = {
  listings: Listing[];
  totalPages: number;
  page: number;
  amenities: Amenity[];
  commute: Commute | null;
  failed: boolean;
};

export function ExploreScreen({
  listings,
  totalPages,
  page,
  amenities,
  commute,
  failed,
}: ScreenProps) {
  const { t, lang } = useT();
  const wide = useWideScreen();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.toString();
  const { isSignedIn, status } = useAppUser();
  const unread = useUnreadCount(isSignedIn && status === "ready", "/listings");

  // The Explore and Map tabs are the same page: one starts with the panel up, the other with it down.
  const view = params.get("view");
  const [stop, setStop] = useState<SheetStop>(view === "map" ? "peek" : "half");
  const [seenView, setSeenView] = useState(view);
  if (view !== seenView) {
    setSeenView(view);
    setStop(view === "map" ? "peek" : "half");
  }
  // "show" only narrows what is on screen, so the counts of the other kinds stay true.
  const kind = TYPE_KINDS[params.get("show") ?? params.get("type") ?? ""] ?? "all";
  const [sort, setSort] = useState<Sort>((params.get("sort") as Sort) || "nearest");
  const [tripOpen, setTripOpen] = useState(false);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  /** On a computer, the map opened over the whole window. A phone lowers its list instead. */
  const [mapOpen, setMapOpen] = useState(false);
  const mapExpanded = wide && mapOpen;
  /** Set once "Search this area" has been used: these replace the first results. */
  const [area, setArea] = useState<Listing[] | null>(null);
  const [linked, setLinked] = useState<Listing | null>(null);
  /** The map has been moved since the list was last filled from it. */
  const [moved, setMoved] = useState(false);
  const [areaFailed, setAreaFailed] = useState(false);
  const map = useRef<MapHandle>(null);
  const settled = useRef(false);

  const locateMe = useCallback((fly: boolean) => {
    navigator.geolocation?.getCurrentPosition(
      (position) => {
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        setOrigin({ point, label: null });
        if (fly) setFlyTarget({ center: [point.lat, point.lng], zoom: 14 });
        setPlaceOpen(false);
      },
      () => undefined,
      { timeout: 5000 },
    );
  }, []);

  // Where the map starts: a listing from the link, a position from the link, or the person's own.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const link = new URLSearchParams(window.location.search);
    const listingId = link.get("listing");
    const lat = Number(link.get("lat") ?? Number.NaN);
    const lng = Number(link.get("lng") ?? Number.NaN);
    if (listingId) {
      getListing(listingId)
        .then((found) => {
          if (!found) return;
          setLinked(found);
          setSelectedId(found.id);
          setStop("peek");
          const point = pointOf(found);
          if (point) setFlyTarget({ center: [point.lat, point.lng], zoom: 15 });
        })
        .catch(() => undefined);
    } else if (Number.isFinite(lat) && Number.isFinite(lng)) {
      setTimeout(() => setFlyTarget({ center: [lat, lng], zoom: 14 }), 0);
    }
    locateMe(false);
  }, [locateMe]);

  const travel = useTravelTimes(commute, {
    city: params.get("city") ?? undefined,
    maxPrice: params.get("maxPrice") ?? undefined,
    bedrooms: params.get("bedrooms") ?? undefined,
  });
  const minutes = readMinutes({ minutes: params.get("minutes") ?? undefined });
  const within = readDistance({ within: params.get("within") ?? undefined });

  const found = area ?? listings;
  const base = linked && !found.some((item) => item.id === linked.id) ? [linked, ...found] : found;
  const narrowed = applyTravelTime(
    withinDistance(base, origin?.point ?? null, within),
    commute ? travel.minutesById : null,
    minutes,
  );
  const shown = sortListings(
    kind === "all" ? narrowed : narrowed.filter((listing) => kindOf(listing) === kind),
    sort,
    origin?.point ?? DEFAULT_POINT,
  );
  const everything = sortListings(narrowed, sort, origin?.point ?? DEFAULT_POINT);
  // On a computer the first card of the first row starts with its pin lit.
  const firstCard =
    shown.find((listing) => kindOf(listing) === "experience" && !isTrip(listing)) ?? shown[0];
  const counts = countByKind(narrowed);
  const selected = shown.find((listing) => listing.id === selectedId) ?? null;
  const filtersOn = FILTER_KEYS.some((key) => params.get(key));
  const mode = commute ? t(MODE_NAMES[commute.by]) : "";
  const travelLines = new Map(
    commute && travel.minutesById
      ? [...travel.minutesById].map(([id, value]) => [
          id,
          t(wide ? "explore.aboutTime" : "explore.aboutTimeTo", {
            minutes: formatNumber(lang, value),
            mode: mode.toLowerCase(),
            place: commute.to,
          }),
        ])
      : [],
  );
  const workplace = commute && QUICK_PLACES.find((place) => place.name === commute.to);
  const here = nearestArea(origin?.point ?? DEFAULT_POINT, lang);
  const areaName = here?.replace(/\s*[0-9০-৯]+$/, "") ?? null;
  const fromTitle = !origin
    ? t("explore.dhaka")
    : (origin.label ?? (here ? `${here}, ${t("explore.dhaka")}` : t("explore.dhaka")));

  useEffect(() => {
    if (!mapExpanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMapOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mapExpanded]);

  /** The first tap closes whatever is open over the map; the next one gives the map the screen. */
  function tapMap() {
    if (layersOpen || placeOpen) {
      setLayersOpen(false);
      setPlaceOpen(false);
      return;
    }
    if (wide) setMapOpen(true);
    else setStop("peek");
  }

  function chooseKind(next: KindFilter) {
    const search = new URLSearchParams(window.location.search);
    search.delete("type");
    if (next === "all") search.delete("show");
    else search.set("show", KIND_TYPES[next]);
    window.history.replaceState(null, "", `/listings${search.size ? `?${search}` : ""}`);
    setSelectedId(null);
    if (stop === "peek") setStop("half");
  }

  function changeTravel(changes: TravelDraft) {
    const next: TravelDraft = { ...changes };
    if (changes.commute === "") Object.assign(next, { by: "", minutes: "" });
    else if (changes.commute) next.by = changes.by ?? commute?.by ?? "TRANSIT";
    router.push(exploreHref(query, next), { scroll: false });
  }

  function selectListing(listing: Listing) {
    setSelectedId(listing.id);
    setStop("peek");
    const point = pointOf(listing);
    if (point) setFlyTarget({ center: [point.lat, point.lng], zoom: 14.5 });
    document
      .getElementById(`card-${listing.id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // A move the page makes itself must not offer to search the new area.
  useEffect(() => {
    settled.current = false;
  }, [flyTarget, origin]);

  // The first move is the map settling on its own places, not the person looking elsewhere.
  const onMoved = useCallback(() => {
    if (!settled.current) {
      window.setTimeout(() => (settled.current = true), 800);
      return;
    }
    setMoved(true);
  }, []);

  /** Fills the list with what is inside the part of the map on screen, and brings the list up. */
  async function searchArea() {
    const sheet = wide ? null : document.querySelector(".explore-panel .drag-sheet");
    const bounds = map.current?.visibleArea(sheet?.getBoundingClientRect().top ?? null);
    if (!bounds) return;
    const inArea = await getMapListings(
      areaQuery(query, {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      }),
    ).catch(() => null);
    setAreaFailed(!inArea);
    if (inArea) {
      setArea(inArea);
      // A listing opened from a link may be elsewhere.
      setLinked(null);
      setSelectedId(null);
      setMoved(false);
    }
    if (wide) {
      if (mapExpanded) setMapOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setStop("half");
      document.querySelector(".explore-panel .drag-sheet-body")?.scrollTo({ top: 0 });
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const words = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    router.push(exploreHref(query, { q: words }));
  }

  const header = (
    <form className="explore-search" role="search" onSubmit={submitSearch}>
      <div className="explore-search-box">
        <label>
          <SymbolIcon name="search" />
          <span className="sr-only">{t("explore.search")}</span>
          <input
            key={params.get("q") ?? ""}
            name="q"
            type="search"
            defaultValue={params.get("q") ?? ""}
            placeholder={t("explore.search")}
            maxLength={100}
            onFocus={() => setStop("full")}
          />
        </label>
        <IconButton
          label={t(filtersOn ? "explore.filtersOn" : "explore.filters")}
          className={`explore-filter-button${filtersOn ? " is-on" : ""}`}
          onClick={() => setFiltersOpen(true)}
        >
          <SymbolIcon name="filter" />
        </IconButton>
      </div>
    </form>
  );

  const other = getDictionary(lang === "en" ? "bn" : "en");
  const askButton = (className: string) => (
    <button type="button" className={className} onClick={() => openAssistant()}>
      <SymbolIcon name="assistant" />
      {t("ask.ai")}
    </button>
  );

  return (
    <main
      className="explore"
      data-stop={stop}
      data-map={mapExpanded ? "full" : undefined}
      data-sheet-area
    >
      <h1 className="sr-only">{t("explore.title")}</h1>

      <div className="explore-panel">
        <DragSheet
          stop={stop}
          onStop={setStop}
          handleLabel={t(stop === "full" ? "explore.showMap" : "explore.openList")}
          header={header}
        >
          <div className="explore-content">
            <div className="explore-controls">
              <div className="explore-kinds">
                {(["all", ...KINDS] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`explore-kind kind-${value}`}
                    aria-pressed={kind === value}
                    onClick={() => chooseKind(value === kind ? "all" : value)}
                  >
                    <span className="explore-kind-icon">
                      <SymbolIcon name={value === "all" ? "explore" : KIND_ICONS[value]} />
                    </span>
                    <span className="explore-kind-name">
                      {t(
                        value === "all"
                          ? "explore.all"
                          : wide
                            ? KIND_TITLES[value]
                            : KIND_NAMES[value],
                      )}
                    </span>
                    {value !== "all" && (
                      <span className="explore-kind-other">{other[KIND_NAMES[value]]}</span>
                    )}
                    {(area || totalPages <= 1) && (
                      <span className="explore-kind-count">
                        {formatNumber(lang, counts[value])}
                      </span>
                    )}
                  </button>
                ))}
                <span className="explore-order">
                  {/* A phone has this button in its search box; a computer's search is the header. */}
                  {wide && (
                    <IconButton
                      label={t(filtersOn ? "explore.filtersOn" : "explore.filters")}
                      className={`explore-filter-wide${filtersOn ? " is-on" : ""}`}
                      onClick={() => setFiltersOpen(true)}
                    >
                      <SymbolIcon name="filter" />
                    </IconButton>
                  )}
                  <select
                    className="explore-sort"
                    aria-label={t("explore.sort")}
                    value={sort}
                    onChange={(event) => setSort(event.target.value as Sort)}
                  >
                    {Object.entries(SORT_TITLES).map(([value, title]) => (
                      <option key={value} value={value}>
                        {t(title)}
                      </option>
                    ))}
                  </select>
                </span>
              </div>

              {(commute || kind === "rent") && (
                <TripBar
                  summary={
                    commute
                      ? t("explore.commute", {
                          place: commute.to,
                          minutes: formatNumber(lang, minutes),
                          mode: mode.toLowerCase(),
                        })
                      : null
                  }
                  note={travel.loading ? t("explore.travelLoading") : travel.error}
                  open={tripOpen}
                  wide={wide}
                  onToggle={() => (wide ? setTripOpen(!tripOpen) : setFiltersOpen(true))}
                  onClear={() => changeTravel({ commute: "" })}
                  value={{
                    commute: commute?.to,
                    by: commute?.by,
                    minutes: String(minutes),
                  }}
                  onChange={changeTravel}
                />
              )}
            </div>

            {areaFailed && <ErrorState message={t("explore.error")} onRetry={searchArea} />}
            {area && shown.length > 0 && (
              <div className="explore-area-note" role="status">
                <span>
                  {t(shown.length === 1 ? "explore.inArea" : "explore.inAreaMany", {
                    n: formatNumber(lang, shown.length),
                  })}
                </span>
                <button type="button" onClick={() => setArea(null)}>
                  {t("explore.showAll")}
                </button>
              </div>
            )}

            {failed && <ErrorState message={t("explore.error")} onRetry={() => router.refresh()} />}
            {!failed && commute && travel.loading && (
              <LoadingState label={t("explore.travelLoading")} lines={1} />
            )}
            {!failed && area && shown.length === 0 && (
              <EmptyState
                title={t("explore.emptyArea")}
                body={t("explore.zoomOut")}
                action={{ label: t("explore.showAll"), onClick: () => setArea(null) }}
              />
            )}
            {!failed && !area && shown.length === 0 && (
              <EmptyState
                title={t("explore.empty")}
                action={{
                  label: t("explore.clearFilters"),
                  onClick: () => {
                    setArea(null);
                    router.push("/listings");
                  },
                }}
              />
            )}
            <ExploreSections
              listings={everything}
              kind={kind}
              wide={wide}
              searching={Boolean(area || params.get("q") || params.get("day"))}
              origin={origin?.point ?? null}
              area={areaName}
              selectedId={selectedId}
              travelLines={travelLines}
              onKind={chooseKind}
              onSeeAll={() => setStop("full")}
              onPoint={setSelectedId}
            />
            {!area && page < totalPages && (
              <Link className="button secondary" href={`/listings?${nextPage(query, page)}`}>
                {t("explore.more")}
              </Link>
            )}
          </div>
        </DragSheet>
      </div>

      {stop === "full" && <div className="explore-ask-full">{askButton("explore-ask")}</div>}

      <div className="explore-stage">
        <section className="explore-map" aria-label={t("explore.map")}>
          <ExploreMap
            listings={shown}
            selectedId={selectedId}
            // A computer always has one pin lit: the first place in the list beside the map.
            litId={selectedId ?? (wide ? (firstCard?.id ?? null) : null)}
            origin={origin?.point ?? null}
            flyTarget={flyTarget}
            layersOpen={layersOpen}
            wide={wide}
            workplace={workplace || null}
            onSelect={selectListing}
            onMoved={onMoved}
            onTap={tapMap}
            handle={map}
          />
        </section>

        {mapExpanded && (
          <button
            type="button"
            className="explore-back glass-strong"
            onClick={() => setMapOpen(false)}
          >
            <SymbolIcon name="arrowBack" size={20} />
            {t("explore.backToList")}
          </button>
        )}

        <div className="explore-top">
          <div className="explore-top-row">
            <button
              type="button"
              className="explore-from glass-strong"
              aria-expanded={placeOpen}
              onClick={() => {
                setPlaceOpen(!placeOpen);
                setLayersOpen(false);
              }}
            >
              <span className="explore-from-icon">
                <SymbolIcon name="locationArrow" size={20} />
              </span>
              <span className="explore-from-text">
                <small>{t(origin && !origin.label ? "explore.current" : "explore.from")}</small>
                <b>{fromTitle}</b>
              </span>
              <SymbolIcon name="chevronDown" size={20} />
            </button>
            {isSignedIn && (
              <Link
                className="icon-button glass-strong explore-bell"
                href="/notifications"
                aria-label={
                  unread > 0
                    ? t("nav.notificationsUnread", { count: unread })
                    : t("nav.notifications")
                }
              >
                <SymbolIcon name="bell" />
                {unread > 0 && <span className="unread-dot" />}
              </Link>
            )}
          </div>
          <div className="explore-top-row explore-host">
            <HostSwitch />
          </div>
          {placeOpen && (
            <div className="explore-place-panel glass-strong">
              <ExplorePlaceSearch
                onUseMine={() => locateMe(true)}
                onChoose={(next) => {
                  setOrigin(next);
                  setPlaceOpen(false);
                  setFlyTarget({ center: [next.point.lat, next.point.lng], zoom: 14.5 });
                }}
              />
            </div>
          )}
        </div>

        {moved && (
          <button type="button" className="explore-search-area glass-strong" onClick={searchArea}>
            {t("explore.searchArea")}
          </button>
        )}

        <div className="explore-tools">
          <div className="explore-tool-row">
            {askButton("explore-ask")}
            <span className="explore-tool-buttons">
              <IconButton
                label={t("explore.places")}
                className="glass-strong"
                aria-pressed={layersOpen}
                onClick={() => {
                  setLayersOpen(!layersOpen);
                  setPlaceOpen(false);
                }}
              >
                <SymbolIcon name="layers" />
              </IconButton>
              <IconButton
                label={t("explore.recentre")}
                className="glass-strong"
                onClick={() => locateMe(true)}
              >
                <SymbolIcon name="recenter" />
              </IconButton>
            </span>
          </div>
          {selected && !layersOpen && (
            <SelectedCard listing={selected} onClose={() => setSelectedId(null)} />
          )}
        </div>
      </div>

      {filtersOpen && (
        <ExploreFilters
          query={query}
          amenities={amenities}
          origin={origin?.point ?? null}
          kind={kind}
          travel={
            commute && travel.minutesById
              ? { key: travelKey(commute.to, commute.by), minutesById: travel.minutesById }
              : null
          }
          onClose={() => setFiltersOpen(false)}
        />
      )}
    </main>
  );
}

function nextPage(query: string, page: number) {
  const next = new URLSearchParams(query);
  next.set("page", String(page + 1));
  return next.toString();
}

function SelectedCard({ listing, onClose }: { listing: Listing; onClose: () => void }) {
  const { t, lang } = useT();
  const price = priceLabel(listing, t, lang);
  const detail = listing.experienceDetails ? whenLine(listing, lang) : factLine(listing, t, lang);
  return (
    <div className="explore-selected glass-strong">
      <Link href={`/listings/${listing.id}`}>
        <ExploreCover listing={listing} />
        <span className="explore-selected-text">
          <b>{listing.title}</b>
          <span>
            {listing.area ?? listing.city}
            {detail && (
              <>
                <br />
                {detail}
              </>
            )}
          </span>
          <span className="explore-selected-price">
            <b>{price.amount}</b> {price.per}
          </span>
        </span>
      </Link>
      <IconButton label={t("explore.close")} onClick={onClose}>
        <SymbolIcon name="close" size={20} />
      </IconButton>
    </div>
  );
}
