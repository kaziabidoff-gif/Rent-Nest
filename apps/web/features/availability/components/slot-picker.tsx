"use client";

import { useId } from "react";
import { useT } from "../../../shared/i18n/provider";
import { formatNumber, localeFor } from "../../../shared/i18n";
import { groupSlots, type Slot } from "../calendar-math";

type Props = {
  slots: Slot[];
  /** ISO start of the chosen slot. */
  selected: string | null;
  onSelect: (startAt: string) => void;
  status: "loading" | "ready" | "error";
  onRetry: () => void;
  /** Show "10:00 – 11:30" instead of just the start (fixed-length sessions). */
  showRange?: boolean;
  legend?: string;
};

export function formatTime(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}

/** Time chips grouped by morning/afternoon/evening. Native radios give arrow-key and screen-reader behaviour for free. */
export function SlotPicker({
  slots,
  selected,
  onSelect,
  status,
  onRetry,
  showRange = false,
  legend,
}: Props) {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const name = useId();
  const visible = slots.filter((slot) => slot.status !== "PAST" && slot.status !== "OUT_OF_RANGE");
  if (status === "loading")
    return (
      <div className="slot-skeleton" role="status" aria-label={t("avail.loading")}>
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className="skeleton" aria-hidden="true" />
        ))}
      </div>
    );
  if (status === "error")
    return (
      <div className="avail-note" role="alert">
        <p>{t("avail.loadError")}</p>
        <button type="button" className="button secondary" onClick={onRetry}>
          {t("state.retry")}
        </button>
      </div>
    );
  if (!visible.length || visible.every((slot) => slot.status !== "AVAILABLE"))
    return (
      <p className="avail-note" role="status">
        {t("avail.noSlots")}
      </p>
    );
  return (
    <div className="slot-groups">
      {groupSlots(visible).map((group) => (
        <fieldset key={group.part} className="slot-group">
          <legend>
            {legend ? `${legend} · ` : ""}
            {t(`avail.${group.part}` as never)}
          </legend>
          <div className="slot-chips">
            {group.slots.map((slot) => {
              const free = slot.status === "AVAILABLE";
              const label = showRange
                ? t("avail.timeRange", {
                    start: formatTime(slot.startAt, locale),
                    end: formatTime(slot.endAt, locale),
                  })
                : formatTime(slot.startAt, locale);
              return (
                <label
                  key={slot.startAt}
                  className={`slot-chip${free ? "" : " is-taken"}${selected === slot.startAt ? " is-chosen" : ""}`}
                >
                  <input
                    type="radio"
                    name={name}
                    value={slot.startAt}
                    disabled={!free}
                    checked={selected === slot.startAt}
                    onChange={() => onSelect(slot.startAt)}
                  />
                  <span className="slot-time">{label}</span>
                  {free && slot.seatsLeft !== undefined && (
                    <span className="slot-state">
                      {t(slot.seatsLeft === 1 ? "exp.seatLeft" : "exp.seatsLeft", {
                        n: formatNumber(lang, slot.seatsLeft),
                      })}
                    </span>
                  )}
                  {!free && (
                    <span className="slot-state">
                      {t(
                        `avail.status.${slot.status === "BLOCKED" ? "BLOCKED" : "BOOKED"}` as never,
                      )}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
