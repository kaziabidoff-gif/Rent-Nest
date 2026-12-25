"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API_BASE_URL } from "@/shared/api/client";
import { TRAVEL_MODES, type Commute, type TravelMode } from "../../search/listing-search";

type Match = {
  id: string;
  title: string;
  city: string;
  area: string | null;
  price: string;
  currency: string;
  bedrooms: number | null;
  amenities: string[];
  imageUrl: string | null;
  commuteSeconds: number;
  commuteDistanceMeters: number;
  travelMode: TravelMode;
  reason: string;
};
type Answer = { key: string; items?: Match[]; error?: string };

type Props = { commute: Commute; city?: string; maxPrice?: string; bedrooms?: string };

const UNAVAILABLE = "Commute matches are temporarily unavailable.";

/** Homes for rent, ranked by the journey from each one to the place the person named. */
export function CommuteResults({ commute, city, maxPrice, bedrooms }: Props) {
  const body = JSON.stringify({
    destination: commute.to,
    travelMode: commute.by,
    filters: { city, maxPrice, bedrooms },
  });
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${API_BASE_URL}/api/v1/matching`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: controller.signal,
    })
      .then(async (response) => {
        const reply = await response.json().catch(() => null);
        if (!response.ok) throw new Error(reply?.error?.message ?? UNAVAILABLE);
        setAnswer({ key: body, items: reply.data });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setAnswer({ key: body, error: cause instanceof Error ? cause.message : UNAVAILABLE });
      });
    return () => controller.abort();
  }, [body]);

  // An answer only counts for the question that is still being asked.
  const current = answer?.key === body ? answer : null;
  return (
    <>
      <p className="muted">
        Homes for rent, nearest by travel time first. Uses your city, highest price and bedroom
        filters, and compares up to 20 recent homes.
      </p>
      {!current && <p role="status">Calculating travel times…</p>}
      {current?.error && (
        <div className="panel" role="alert">
          {current.error}
        </div>
      )}
      {current?.items && <Matches items={current.items} />}
    </>
  );
}

function Matches({ items }: { items: Match[] }) {
  if (!items.length)
    return (
      <div className="panel">
        <h3>No homes with a route found.</h3>
        <p className="muted">Try a different place or remove some filters.</p>
      </div>
    );
  return (
    <div className="listing-grid">
      {items.map((item) => (
        <Link className="card" key={item.id} href={`/listings/${item.id}`}>
          <div
            className="card-image"
            style={
              item.imageUrl
                ? {
                    backgroundImage: `url("${item.imageUrl}")`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : {}
            }
          >
            {item.imageUrl ? "" : "Rental home"}
          </div>
          <div className="card-body">
            <h3>{item.title}</h3>
            <p>
              {item.area ? `${item.area}, ` : ""}
              {item.city}
            </p>
            <p className="price">
              {item.currency} {item.price}{" "}
              <span className="muted">· {item.bedrooms ?? "—"} bedrooms</span>
            </p>
            <p>{item.amenities.join(" · ") || "Amenities not specified"}</p>
            <p>{item.reason}</p>
            <small>
              ~{Math.max(1, Math.round(item.commuteSeconds / 60))} min{" "}
              {TRAVEL_MODES[item.travelMode].toLowerCase()} ·{" "}
              {(item.commuteDistanceMeters / 1000).toFixed(1)} km
            </small>
          </div>
        </Link>
      ))}
    </div>
  );
}
