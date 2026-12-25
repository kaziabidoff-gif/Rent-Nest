"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

const PickerMap = dynamic(() => import("./location-picker-map"), {
  ssr: false,
  loading: () => <div className="picker-map picker-loading">Loading map…</div>,
});

type Props = {
  latitude: string;
  longitude: string;
  onPick: (latitude: string, longitude: string) => void;
};

/** "Set on map": opens at the user's location, the user pans the map under a fixed pin and confirms. */
export function LocationPicker({ latitude, longitude, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<[number, number] | null>(null);
  const [note, setNote] = useState("");
  const [center, setCenter] = useState<[number, number] | null>(null);

  function openPicker() {
    const lat = Number(latitude),
      lng = Number(longitude);
    const existing: [number, number] | null =
      latitude !== "" && longitude !== "" && Number.isFinite(lat) && Number.isFinite(lng)
        ? [lat, lng]
        : null;
    setNote("");
    setOpen(true);
    if (existing) {
      setStart(existing);
      return;
    }
    setStart([23.8103, 90.4125]); // Dhaka until the browser answers
    if (!navigator.geolocation) {
      setNote("Location is not available in this browser. Move the map to your place.");
      return;
    }
    setNote("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStart([pos.coords.latitude, pos.coords.longitude]);
        setNote("");
      },
      () => setNote("Could not get your location. Move the map to your place."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function confirm() {
    if (!center) return;
    onPick(center[0].toFixed(6), center[1].toFixed(6));
    setOpen(false);
  }

  return (
    <div className="location-picker">
      {!open ? (
        <button type="button" className="button secondary" onClick={openPicker}>
          Set on map
        </button>
      ) : (
        <div className="picker-panel">
          <p className="muted picker-hint">
            {note || "Move the map so the pin sits on your property, then press the button."}
          </p>
          {start && <PickerMap target={start} onCenter={setCenter} />}
          <div className="form-actions">
            <button type="button" className="button" onClick={confirm} disabled={!center}>
              Use this location
            </button>
            <button type="button" className="button secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
          {center && (
            <p className="muted picker-coords">
              {center[0].toFixed(6)}, {center[1].toFixed(6)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
