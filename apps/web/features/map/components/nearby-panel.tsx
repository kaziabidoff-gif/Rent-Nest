"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { Icon } from "@/shared/ui/icons/icon";
import { type Listing } from "@/features/listings/listings.types";
import { useT } from "@/shared/i18n/provider";
import { useNearby } from "./nearby-provider";
import "./nearby.css";

const NearbyMap = dynamic(() => import("./nearby-map"), {
  ssr: false,
  loading: () => <div className="nearby-loading" aria-hidden="true" />,
});

/**
 * The dashboard map band: a card between the overview tiles and the content, on every screen size.
 * Header buttons smoothly Hide/Show it (the box collapses with an eased row transition) and Expand/Shrink
 * it (the height eases between two sizes). The map mounts when first shown and stays mounted while hidden,
 * so showing it again is instant and tiles are not re-downloaded.
 */
export function NearbyPanel({ ownListings }: { ownListings?: Listing[] }) {
  const { t } = useT();
  const { center } = useNearby();
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fullHref = `/listings?view=map&lat=${center.lat.toFixed(5)}&lng=${center.lng.toFixed(5)}`;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && expanded) setExpanded(false);
  };

  return (
    <aside
      className={`nearby-panel${hidden ? " is-hidden" : ""}${expanded ? " is-expanded" : ""}`}
      aria-label={t("map.title")}
      onKeyDown={onKey}
    >
      <div className="nearby-bar">
        <h2 className="nearby-title">
          <Icon name="map" size={18} />
          {t("map.title")}
        </h2>
        <div className="nearby-actions">
          <button
            type="button"
            className="nearby-btn"
            aria-pressed={expanded}
            aria-label={expanded ? t("map.collapse") : t("map.expand")}
            onClick={() => setExpanded((value) => !value)}
            disabled={hidden}
          >
            <Icon name={expanded ? "shrink" : "expand"} size={18} />
            <span>{expanded ? t("map.collapse") : t("map.expand")}</span>
          </button>
          <button
            type="button"
            className="nearby-btn"
            aria-expanded={!hidden}
            aria-controls="nearby-body"
            onClick={() => setHidden((value) => !value)}
          >
            <Icon name="chevron" size={18} className="nearby-chevron" />
            <span>{hidden ? t("map.show") : t("map.hide")}</span>
          </button>
        </div>
      </div>
      <div id="nearby-body" className="nearby-collapse" aria-hidden={hidden} inert={hidden}>
        <div className="nearby-clip">
          <div className="nearby-stage">
            <NearbyMap ownListings={ownListings} />
            <Link className="nearby-full" href={fullHref}>
              {t("map.full")}
              <Icon name="arrow" size={16} />
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
