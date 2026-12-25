"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { availabilityApi, type AgendaListing } from "../availability.api";
import { addDays, instantFor, parseClock, todayKey, type DateKey } from "../calendar-math";

type Props = {
  open: boolean;
  onClose: () => void;
  listings: AgendaListing[];
  initialListingId?: string;
  initialDate?: DateKey | null;
  onAdded: () => void;
};

/** Native <dialog>: the browser traps focus, closes on Esc and restores focus to the opener. */
export function BlockDialog({
  open,
  onClose,
  listings,
  initialListingId,
  initialDate,
  onAdded,
}: Props) {
  const { t } = useT();
  const { getToken } = useAuth();
  const ref = useRef<HTMLDialogElement>(null);
  const [listingId, setListingId] = useState(initialListingId ?? listings[0]?.id ?? "");
  const [from, setFrom] = useState<DateKey>(initialDate ?? todayKey());
  const [to, setTo] = useState<DateKey>(initialDate ?? todayKey());
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!listingId) {
      setError(t("block.needListing"));
      return;
    }
    if (to < from) {
      setError(t("block.order"));
      return;
    }
    const startMinutes = parseClock(startTime);
    const endMinutes = parseClock(endTime);
    if (
      !allDay &&
      (startMinutes === null || endMinutes === null || (to === from && endMinutes <= startMinutes))
    ) {
      setError(t("hours.errEnd"));
      return;
    }
    const startAt = instantFor(from, allDay ? 0 : (startMinutes as number));
    const endAt = allDay ? instantFor(addDays(to, 1), 0) : instantFor(to, endMinutes as number);
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) throw new Error();
      await availabilityApi.addBlock(token, listingId, {
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        reason,
      });
      setReason("");
      onAdded();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("block.error"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="avail-dialog"
      aria-labelledby="block-title"
      onClose={onClose}
      onCancel={onClose}
    >
      <form onSubmit={submit}>
        <h3 id="block-title">{t("block.title")}</h3>
        <label>
          {t("host.cal.listing")}
          <select value={listingId} onChange={(event) => setListingId(event.target.value)} required>
            {listings.map((listing) => (
              <option key={listing.id} value={listing.id}>
                {listing.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("block.from")}
          <input
            type="date"
            value={from}
            min={todayKey()}
            onChange={(event) => {
              setFrom(event.target.value);
              if (event.target.value > to) setTo(event.target.value);
            }}
            required
          />
        </label>
        <label>
          {t("block.to")}
          <input
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
            required
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(event) => setAllDay(event.target.checked)}
          />
          {t("block.allDay")}
        </label>
        {!allDay && (
          <>
            <label>
              {t("block.start")}
              <input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                required
              />
            </label>
            <label>
              {t("block.end")}
              <input
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                required
              />
            </label>
          </>
        )}
        <label>
          {t("block.reason")}
          <input
            type="text"
            maxLength={255}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-describedby="block-reason-help"
          />
          <small id="block-reason-help">{t("block.reasonHelp")}</small>
        </label>
        {error && (
          <p role="alert" className="avail-error">
            {error}
          </p>
        )}
        <div className="avail-actions">
          <button className="button" type="submit" disabled={saving}>
            {t("block.submit")}
          </button>
          <button className="button secondary" type="button" onClick={onClose}>
            {t("block.cancel")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
