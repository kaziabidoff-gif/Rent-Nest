"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

type TravelMode = "DRIVE" | "TRANSIT" | "WALK" | "BICYCLE";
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

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const modeLabels: Record<TravelMode, string> = {
  DRIVE: "Driving",
  TRANSIT: "Transit",
  WALK: "Walking",
  BICYCLE: "Cycling",
};

export default function MatchingForm() {
  const [destination, setDestination] = useState("");
  const [travelMode, setTravelMode] = useState<TravelMode>("DRIVE");
  const [city, setCity] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [items, setItems] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setItems(null);
    try {
      const response = await fetch(`${API}/api/v1/matching`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destination, travelMode, filters: { city, maxPrice, bedrooms } }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(body?.error?.message ?? "Commute matches are temporarily unavailable.");
      setItems(body.data as Match[]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Commute matches are temporarily unavailable.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="search-bar match-form" onSubmit={submit}>
        <input
          required
          minLength={2}
          maxLength={300}
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          placeholder="Work, school, or destination address"
          aria-label="Destination address"
        />
        <select
          value={travelMode}
          onChange={(event) => setTravelMode(event.target.value as TravelMode)}
          aria-label="Travel mode"
        >
          {Object.entries(modeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <input
          value={city}
          maxLength={100}
          onChange={(event) => setCity(event.target.value)}
          placeholder="City or neighbourhood (optional)"
          aria-label="City or neighbourhood"
        />
        <input
          type="number"
          min="1"
          value={maxPrice}
          onChange={(event) => setMaxPrice(event.target.value)}
          placeholder="Max monthly rent (BDT)"
          aria-label="Maximum monthly rent"
        />
        <input
          type="number"
          min="0"
          max="20"
          value={bedrooms}
          onChange={(event) => setBedrooms(event.target.value)}
          placeholder="Bedrooms"
          aria-label="Bedrooms"
        />
        <button className="button" disabled={busy}>
          {busy ? "Calculating commutes…" : "Find nearby rentals"}
        </button>
      </form>
      <p className="muted">
        Results are ranked by estimated route time to your destination. Up to 20 recent listings
        with mapped coordinates are compared.
      </p>
      {busy && <p role="status">Calculating travel times…</p>}
      {error && (
        <div className="panel" role="alert">
          {error}
        </div>
      )}
      {items &&
        (!items.length ? (
          <div className="panel">
            <h3>No routeable properties found.</h3>
            <p className="muted">Try a different destination or remove some filters.</p>
          </div>
        ) : (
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
                    {modeLabels[item.travelMode].toLowerCase()} ·{" "}
                    {(item.commuteDistanceMeters / 1000).toFixed(1)} km
                  </small>
                </div>
              </Link>
            ))}
          </div>
        ))}
    </>
  );
}
