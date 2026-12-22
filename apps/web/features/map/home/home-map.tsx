"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "../../../shared/i18n/provider";
import { Icon } from "../../../shared/ui/icons/icon";
import { coverImageUrl, formatLocation } from "../../listings/api";
import { formatMoney, priceSuffix } from "../../listings/listing-format";
import { boundsAround } from "../components/geo";
import { pinGlyph } from "../components/pin-glyph";
import type { MapTarget } from "./home-map-canvas";
import { HOME_KINDS, HOME_MAP_LIMIT, LAUNCH_AREAS, LAUNCH_BOX, homeListHref, type HomeKind, type LaunchArea } from "./home-map-query";
import { useHomeMap } from "./use-home-map";
import "./home-map.css";

const Canvas = dynamic(() => import("./home-map-canvas"), { ssr: false, loading: () => <div className="home-leaflet" aria-hidden="true" /> });
const AROUND_ME_M = 3000;
const LOCATE_TIMEOUT_MS = 8000;

/** The home page's main tool: one question, what to look for, and a map of what is there. */
export function HomeMap() {
  const { t } = useT();
  const [kind, setKind] = useState<HomeKind>("all");
  const [area, setArea] = useState<LaunchArea | "launch" | "me">("launch");
  const [target, setTarget] = useState<MapTarget>({ box: LAUNCH_BOX });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [locateState, setLocateState] = useState<"idle" | "busy" | "failed">("idle");
  const { listings, status, setBox, retry } = useHomeMap(kind);
  const list = useRef<HTMLUListElement>(null);

  // Brings the chosen pin's card into view by moving the list only, never the page.
  useEffect(() => {
    const card = selectedId ? list.current?.querySelector<HTMLElement>(`[data-id="${selectedId}"]`) : null;
    if (card && list.current) list.current.scrollTo({ top: card.offsetTop - 8, left: card.offsetLeft - 8, behavior: "smooth" });
  }, [selectedId]);

  function goTo(next: LaunchArea | "launch") {
    setArea(next);
    setTarget({ box: LAUNCH_AREAS.find((item) => item.id === next)?.box ?? LAUNCH_BOX });
  }

  function locate() {
    if (!navigator.geolocation) { setLocateState("failed"); return; }
    setLocateState("busy");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition([coords.latitude, coords.longitude]);
        setTarget({ box: boundsAround({ lat: coords.latitude, lng: coords.longitude }, AROUND_ME_M) });
        setArea("me");
        setLocateState("idle");
      },
      () => setLocateState("failed"),
      { timeout: LOCATE_TIMEOUT_MS },
    );
  }

  const summary = status === "loading" ? t("home.map.loading")
    : status === "error" ? t("state.error")
      : listings.length === 0 ? t("home.map.empty")
        : t(listings.length >= HOME_MAP_LIMIT ? "home.map.countMax" : "home.map.count", { count: listings.length });

  return (
    <section className="home-map" aria-labelledby="home-question">
      <div className="home-map-head">
        <h1 id="home-question">{t("home.map.question")}</h1>
        <form className="home-map-search" action="/listings" method="get" role="search">
          <label><Icon name="search" size={18} /><span className="sr-only">{t("home.map.search")}</span><input name="q" placeholder={t("home.map.search")} maxLength={100} autoComplete="off" /></label>
          <button className="button" type="submit">{t("hero.go")}</button>
        </form>
      </div>
      <div className="home-map-chips" role="group" aria-label={t("home.map.kinds")}>
        {HOME_KINDS.map((item) => (
          <button key={item.id} type="button" className="home-chip" aria-pressed={kind === item.id} onClick={() => { setKind(item.id); setSelectedId(null); }}><Icon name={item.icon} size={16} />{t(`home.kind.${item.id}`)}</button>
        ))}
      </div>
      <div className="home-map-body">
        <div className="home-map-canvas">
          <Canvas listings={listings} selectedId={selectedId} target={target} position={position} onSelect={setSelectedId} onBox={setBox} />
        </div>
        <div className="home-map-side">
          <div className="home-map-areas" role="group" aria-label={t("home.map.areas")}>
            <button type="button" className="home-area" aria-pressed={area === "launch"} onClick={() => goTo("launch")}>{t("home.area.launch")}</button>
            {LAUNCH_AREAS.map((item) => <button key={item.id} type="button" className="home-area" aria-pressed={area === item.id} onClick={() => goTo(item.id)}>{t(`home.area.${item.id}`)}</button>)}
            <button type="button" className="home-area" aria-pressed={area === "me"} disabled={locateState === "busy"} onClick={locate}><Icon name="crosshair" size={15} />{t("home.map.nearMe")}</button>
          </div>
          {locateState === "failed" && <p className="home-map-note" role="status">{t("home.map.locateFailed")}</p>}
          <div className="home-map-summary"><p role="status">{summary}</p>{status === "error" ? <button type="button" className="link-button" onClick={retry}>{t("state.retry")}</button> : <Link href={homeListHref(kind)}>{t("home.map.seeAll")}</Link>}</div>
          <ul className="home-map-list" ref={list}>
            {listings.map((listing) => (
              <li key={listing.id} data-id={listing.id} className={listing.id === selectedId ? "is-selected" : undefined}>
                <Link href={`/listings/${listing.id}`}>
                  <span className="home-map-thumb">{coverImageUrl(listing.media) ? <img src={coverImageUrl(listing.media) ?? undefined} alt="" loading="lazy" /> : <Icon name={pinGlyph(listing)} size={24} />}</span>
                  <span className="home-map-text"><strong>{listing.title}</strong><span>{formatLocation(listing)}</span><b>{formatMoney(listing.price)} <small>{priceSuffix(listing)}</small></b></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
