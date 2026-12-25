"use client";

/** "Travel to work or school": the trip bar over the results and the controls it opens. */
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import { type TravelMode } from "../search/listing-search";
import { DEFAULT_MINUTES, MODE_NAMES, TRAVEL_MINUTES } from "./explore-query";

/** Places people in Dhaka often travel to, offered so nobody has to type them. */
export const QUICK_PLACES = [
  { name: "Farmgate", lat: 23.7575, lng: 90.3896 },
  { name: "Karwan Bazar", lat: 23.751, lng: 90.3934 },
  { name: "Shahbag", lat: 23.7383, lng: 90.3956 },
  { name: "New Market", lat: 23.7333, lng: 90.3846 },
];

export type TravelDraft = { commute?: string; by?: string; minutes?: string };

const MODE_ICONS: Record<TravelMode, SymbolName> = {
  TRANSIT: "bus",
  DRIVE: "car",
  BICYCLE: "bicycle",
  WALK: "walk",
};

export function TravelFields({
  value,
  onChange,
}: {
  value: TravelDraft;
  onChange: (changes: TravelDraft) => void;
}) {
  const { t, lang } = useT();
  const place = value.commute ?? "";
  return (
    <div className="travel-fields">
      <input
        className="travel-place"
        aria-label={t("explore.travelPlace")}
        placeholder={t("explore.travelPlace")}
        defaultValue={place}
        key={place}
        maxLength={300}
        onBlur={(event) => onChange({ commute: event.target.value.trim() })}
        onKeyDown={(event) => {
          if (event.key === "Enter") onChange({ commute: event.currentTarget.value.trim() });
        }}
      />
      <div className="travel-places">
        {QUICK_PLACES.map(({ name }) => (
          <button
            type="button"
            key={name}
            className="explore-pill"
            aria-pressed={place === name}
            onClick={() => onChange({ commute: place === name ? "" : name })}
          >
            {name}
          </button>
        ))}
      </div>
      {place && (
        <div className="travel-ways">
          <div className="travel-modes">
            {(Object.keys(MODE_NAMES) as TravelMode[]).map((mode) => (
              <button
                type="button"
                key={mode}
                aria-pressed={(value.by || "TRANSIT") === mode}
                onClick={() => onChange({ by: mode })}
              >
                <SymbolIcon name={MODE_ICONS[mode]} size={20} />
                {t(MODE_NAMES[mode])}
              </button>
            ))}
          </div>
          <div className="travel-minutes">
            {TRAVEL_MINUTES.map((minutes) => (
              <button
                type="button"
                key={minutes}
                className="explore-pill"
                aria-pressed={Number(value.minutes || DEFAULT_MINUTES) === minutes}
                onClick={() => onChange({ minutes: String(minutes) })}
              >
                {t("explore.min", { n: formatNumber(lang, minutes) })}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function TripBar({
  summary,
  note,
  open,
  wide,
  onToggle,
  onClear,
  value,
  onChange,
}: {
  /** "Farmgate in 30 min by bus", or null when no place is chosen. */
  summary: string | null;
  /** Calculating, or why the times could not be worked out. */
  note: string | null;
  open: boolean;
  wide: boolean;
  onToggle: () => void;
  onClear: () => void;
  value: TravelDraft;
  onChange: (changes: TravelDraft) => void;
}) {
  const { t } = useT();
  const expanded = wide && open;
  return (
    <div className={`explore-trip${expanded ? " is-open" : ""}`}>
      <div className="explore-trip-bar">
        <SymbolIcon name="commute" size={20} />
        <span>
          {summary ?? t("explore.howFar")}
          {note && <small role="status">{note}</small>}
        </span>
        {expanded && summary && (
          <button type="button" className="is-quiet" onClick={onClear}>
            {t("explore.clear")}
          </button>
        )}
        <button type="button" aria-expanded={wide ? open : undefined} onClick={onToggle}>
          {t(expanded ? "explore.done" : summary ? "explore.change" : "explore.add")}
        </button>
      </div>
      {expanded && <TravelFields value={value} onChange={onChange} />}
    </div>
  );
}
