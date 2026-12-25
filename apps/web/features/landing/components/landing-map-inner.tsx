"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Marker } from "react-leaflet";
import { getMapListings } from "@/features/map/map.api";
import { type Listing } from "@/features/listings/listings.types";
import { BaseMap } from "@/features/map/components/base-map";
import { pinLabel, pricePinIcon } from "@/features/map/components/price-pin";

export default function LandingMapInner() {
  const router = useRouter();
  const [listings, setListings] = useState<Listing[]>([]);

  useEffect(() => {
    let live = true;
    getMapListings("?limit=30")
      .then((items) => {
        if (live) setListings(items);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="landing-map-box">
      <BaseMap className="leaflet-map landing-leaflet">
        {listings
          .filter(
            (l) => typeof l.publicLatitude === "number" && typeof l.publicLongitude === "number",
          )
          .map((l) => (
            <Marker
              key={l.id}
              position={[l.publicLatitude as number, l.publicLongitude as number]}
              icon={pricePinIcon(l, false)}
              title={pinLabel(l)}
              eventHandlers={{ click: () => router.push(`/listings/${l.id}`) }}
            />
          ))}
      </BaseMap>
    </div>
  );
}
