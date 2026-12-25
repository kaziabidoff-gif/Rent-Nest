"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Marker, Popup } from "react-leaflet";
import { Icon } from "@/shared/ui/icons/icon";
import { coverImageUrl } from "@/features/listings/listing-format";
import { type Listing } from "@/features/listings/listings.types";
import { formatMoney, priceSuffix } from "@/features/listings/listing-format";
import { useT } from "@/shared/i18n/provider";
import { BaseMap, FitCircle, RadiusCircle, UserDot } from "./base-map";
import { NEARBY_RADIUS_M } from "./geo";
import { useNearby } from "./nearby-provider";
import { pinLabel, pricePinIcon } from "./price-pin";

/** The dashboard map: 1 km circle, price pins, popup cards. `ownListings` adds a host's own published listings. */
export default function NearbyMap({ ownListings = [] }: { ownListings?: Listing[] }) {
  const { t } = useT();
  const { center, position, listings, status, locationOff, locating, locate, retry } = useNearby();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const centerTuple = useMemo<[number, number]>(() => [center.lat, center.lng], [center]);
  const pins = useMemo(() => {
    const seen = new Set<string>();
    return [...listings, ...ownListings.filter((item) => item.status === "PUBLISHED")].filter(
      (item) => {
        if (seen.has(item.id) || item.publicLatitude === null || item.publicLongitude === null)
          return false;
        seen.add(item.id);
        return true;
      },
    );
  }, [listings, ownListings]);

  return (
    <div className="nearby-map">
      <div className="nearby-toolbar">
        <button type="button" className="map-locate" onClick={locate} disabled={locating}>
          <Icon name="crosshair" size={16} />
          {t("map.useLocation")}
        </button>
        {locationOff && (
          <p className="map-note" role="status">
            {t("map.off")}
          </p>
        )}
      </div>
      <a className="skip-link" href="#nearby-after">
        Skip map
      </a>
      <div className="nearby-canvas">
        <BaseMap className="leaflet-map nearby-leaflet">
          <FitCircle center={centerTuple} radius={NEARBY_RADIUS_M} />
          <RadiusCircle center={centerTuple} radius={NEARBY_RADIUS_M} />
          {position && <UserDot position={centerTuple} />}
          {pins.map((listing) => (
            <Marker
              key={listing.id}
              position={[Number(listing.publicLatitude), Number(listing.publicLongitude)]}
              icon={pricePinIcon(listing, listing.id === selectedId)}
              title={pinLabel(listing)}
              eventHandlers={{
                click: () => setSelectedId(listing.id),
                popupclose: () =>
                  setSelectedId((current) => (current === listing.id ? null : current)),
              }}
            >
              <Popup>
                {coverImageUrl(listing.media) && (
                  /* eslint-disable-next-line @next/next/no-img-element */ <img
                    className="map-popup-cover"
                    src={coverImageUrl(listing.media) ?? undefined}
                    alt=""
                  />
                )}
                <strong>{listing.title}</strong>
                <br />
                {formatMoney(listing.price)} {priceSuffix(listing)}
                <br />
                <Link href={`/listings/${listing.id}`}>{t("cta.learn")}</Link>
              </Popup>
            </Marker>
          ))}
        </BaseMap>
        {status === "ready" && pins.length === 0 && <p className="map-overlay">{t("map.empty")}</p>}
        {status === "error" && (
          <p className="map-overlay">
            <span>{t("state.error")}</span>{" "}
            <button type="button" onClick={retry}>
              {t("state.retry")}
            </button>
          </p>
        )}
      </div>
      <span id="nearby-after" />
    </div>
  );
}
