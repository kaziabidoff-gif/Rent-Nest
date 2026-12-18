"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { Listing } from "../../listings/api";
import { useT } from "../../../shared/i18n/provider";
import { useNearby } from "./nearby-provider";
import "./nearby.css";

const NearbyMap = dynamic(() => import("./nearby-map"), { ssr: false, loading: () => <div className="nearby-loading" aria-hidden="true" /> });

/**
 * Map panel for the dashboards. Desktop: a sticky card beside the main column. Phone: a collapsible
 * block that stays closed (and does not mount the map) until opened, which saves data.
 */
export function NearbyPanel({ ownListings }: { ownListings?: Listing[] }) {
  const { t } = useT();
  const { center } = useNearby();
  const [openOnPhone, setOpenOnPhone] = useState(false);
  const fullHref = `/map?lat=${center.lat.toFixed(5)}&lng=${center.lng.toFixed(5)}`;

  return (
    <aside className="nearby-panel" aria-label={t("map.title")}>
      <button type="button" className="nearby-toggle" aria-expanded={openOnPhone} aria-controls="nearby-body" onClick={() => setOpenOnPhone((value) => !value)}>
        <span>{t("map.title")}</span><span aria-hidden="true">{openOnPhone ? "▴" : "▾"}</span>
      </button>
      <div id="nearby-body" className={`nearby-body${openOnPhone ? " is-open" : ""}`}>
        <h2 className="nearby-title">{t("map.title")}</h2>
        <NearbyMapGate open={openOnPhone}><NearbyMap ownListings={ownListings} /></NearbyMapGate>
        <Link className="nearby-full" href={fullHref}>{t("map.full")} →</Link>
      </div>
    </aside>
  );
}

const WIDE = "(min-width: 1024px)";
const subscribeWide = (callback: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};

/** Desktop always mounts the map; on phones it mounts only once opened. */
function NearbyMapGate({ open, children }: { open: boolean; children: React.ReactNode }) {
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);
  return wide || open ? <>{children}</> : null;
}
