"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatNumber, localeFor } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import { ErrorState, Skeleton } from "../../../shared/ui/states";
import { availabilityApi, type Agenda, type AgendaEvent } from "../api";
import {
  addMonths,
  datesTouched,
  instantFor,
  monthOf,
  todayKey,
  addDays,
  type DateKey,
  type DayStatus,
  type MonthKey,
} from "../calendar-math";
import { BlockDialog } from "./block-dialog";
import { MonthCalendar, type CalendarCell } from "./month-calendar";
import { WeeklyHoursEditor } from "./weekly-hours-editor";

type Tab = "calendar" | "hours";
type Loaded = { key: string; agenda: Agenda | null; failed: boolean };
const LEGEND: DayStatus[] = ["AVAILABLE", "BOOKED", "BLOCKED", "PAST"];

/** Host → Calendar: month agenda of bookings, visits and blocks, quick blocking, and the weekly opening hours. */
export function HostCalendar() {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const { getToken } = useAuth();
  const [tab, setTab] = useState<Tab>("calendar");
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [listingId, setListingId] = useState("");
  const [selected, setSelected] = useState<DateKey | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [listings, setListings] = useState<Agenda["listings"]>([]);
  const [notice, setNotice] = useState("");
  const key = `${month}|${listingId}|${reloadKey}`;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error();
        const agenda = await availabilityApi.agenda(token, month, listingId || undefined);
        if (cancelled) return;
        setListings(agenda.listings);
        setLoaded({ key, agenda, failed: false });
      } catch {
        if (!cancelled) setLoaded({ key, agenda: null, failed: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, month, listingId, key]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const current = loaded && loaded.key === key ? loaded : null;
  const events = useMemo(() => current?.agenda?.events ?? [], [current]);
  const today = todayKey();

  const { days, byDate } = useMemo(() => {
    const map: Record<DateKey, AgendaEvent[]> = {};
    for (const event of events)
      for (const date of datesTouched(event.startAt, event.endAt)) (map[date] ??= []).push(event);
    const cells: Record<DateKey, CalendarCell> = {};
    for (let day = 1; day <= 31; day += 1) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      const list = map[date] ?? [];
      const dayStart = instantFor(date).getTime();
      const wholeDayBlocked = list.some(
        (event) =>
          event.kind === "BLOCK" &&
          new Date(event.startAt).getTime() <= dayStart &&
          new Date(event.endAt).getTime() >= dayStart + 86_400_000,
      );
      cells[date] = {
        status:
          date < today
            ? "PAST"
            : wholeDayBlocked
              ? "BLOCKED"
              : list.some((event) => event.kind !== "BLOCK")
                ? "BOOKED"
                : "AVAILABLE",
      };
    }
    return { days: cells, byDate: map };
  }, [events, month, today]);

  const badges = useMemo(
    () =>
      Object.fromEntries(Object.entries(byDate).map(([date, list]) => [date, String(list.length)])),
    [byDate],
  );
  const selectedEvents = selected ? (byDate[selected] ?? []) : [];
  const listingTitle = (id: string) => listings.find((listing) => listing.id === id)?.title ?? "";
  const withoutHours = listings.filter(
    (listing) => (listingId ? listing.id === listingId : true) && !listing.hasHours,
  );
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Dhaka",
    }).format(new Date(iso));
  const dateLabel = (key: DateKey) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(
      new Date(`${key}T00:00:00Z`),
    );

  async function removeBlock(event: Extract<AgendaEvent, { kind: "BLOCK" }>) {
    try {
      const token = await getToken();
      if (!token) throw new Error();
      await availabilityApi.removeBlock(token, event.listingId, event.id);
      setNotice(t("block.removed"));
      reload();
    } catch {
      setNotice(t("block.removeError"));
    }
  }

  if (current?.failed) return <ErrorState message={t("host.cal.loadError")} onRetry={reload} />;
  if (current && !listings.length)
    return (
      <div className="hcal-card" role="status">
        <p>{t("host.cal.noListings")}</p>
      </div>
    );

  return (
    <div>
      <div className="hcal-bar">
        <label>
          {t("host.cal.listing")}
          <select
            value={listingId}
            onChange={(event) => {
              setListingId(event.target.value);
              setSelected(null);
            }}
          >
            <option value="">{t("host.cal.all")}</option>
            {listings.map((listing) => (
              <option key={listing.id} value={listing.id}>
                {listing.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="button"
          disabled={!listings.length}
          onClick={() => setBlockOpen(true)}
        >
          {t("host.cal.blockDates")}
        </button>
      </div>

      <h2 className="hcal-heading">{t("host.cal.title")}</h2>
      {withoutHours.length > 0 && (
        <div className="nudge" role="status">
          <p>
            {t("host.cal.noHours", {
              title:
                withoutHours.length === 1
                  ? withoutHours[0].title
                  : `${withoutHours.length} ${t("tab.listings").toLowerCase()}`,
            })}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              if (withoutHours.length === 1) setListingId(withoutHours[0].id);
              setTab("hours");
            }}
          >
            {t("host.cal.setHours")}
          </button>
        </div>
      )}

      <div className="hcal-tabs" role="tablist" aria-label={t("host.cal.title")}>
        {(["calendar", "hours"] as const).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`hcal-tab-${name}`}
            aria-selected={tab === name}
            aria-controls={`hcal-panel-${name}`}
            tabIndex={tab === name ? 0 : -1}
            className="hcal-tab"
            onClick={() => setTab(name)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                setTab(name === "calendar" ? "hours" : "calendar");
                document
                  .getElementById(`hcal-tab-${name === "calendar" ? "hours" : "calendar"}`)
                  ?.focus();
              }
            }}
          >
            {t(`host.cal.tab.${name}` as never)}
          </button>
        ))}
      </div>

      {tab === "calendar" && (
        <div
          className="hcal"
          role="tabpanel"
          id="hcal-panel-calendar"
          aria-labelledby="hcal-tab-calendar"
        >
          <div className="hcal-card">
            <MonthCalendar
              month={month}
              onMonthChange={(next) => {
                setMonth(next);
                setSelected(null);
              }}
              days={days}
              mode="single"
              start={selected}
              isSelectable={() => true}
              explain={() => ""}
              onSelect={(date) => {
                setSelected(date);
                setNotice("");
              }}
              minMonth={addMonths(monthOf(today), -12)}
              maxMonth={addMonths(monthOf(today), 24)}
              loading={!current}
              badges={badges}
              legend={LEGEND}
            />
          </div>
          <div className="hcal-side">
            <div className="hcal-card" aria-live="polite">
              <h3>{selected ? dateLabel(selected) : t("host.cal.title")}</h3>
              {!current && <Skeleton height={80} />}
              {current && selected && selectedEvents.length === 0 && (
                <p className="avail-note">{t("host.cal.empty")}</p>
              )}
              {selectedEvents.length > 0 && (
                <ul className="event-list">
                  {selectedEvents.map((event) => (
                    <li key={`${event.kind}-${event.id}`}>
                      <span
                        className={`event-kind${event.kind === "BOOKING" && event.status === "PENDING_PROVIDER" ? " event-pending" : ""}`}
                      >
                        {event.kind === "BOOKING"
                          ? t("host.cal.booking")
                          : event.kind === "VISIT"
                            ? t("host.cal.visit")
                            : t("host.cal.block")}
                        {event.kind === "BOOKING" &&
                          ` · ${event.status === "PENDING_PROVIDER" ? t("host.cal.pending") : t("host.cal.confirmed")}`}
                      </span>
                      <strong>{listingTitle(event.listingId)}</strong>
                      <span>
                        {time(event.startAt)} – {time(event.endAt)}
                      </span>
                      {event.kind === "BOOKING" && (
                        <span>
                          {event.customerName} ·{" "}
                          {t("host.cal.guests", { n: formatNumber(lang, event.guestCount) })}
                        </span>
                      )}
                      {event.kind === "BLOCK" && event.reason && <span>{event.reason}</span>}
                      {event.kind === "BOOKING" && (
                        <Link href={`/provider/bookings/${event.id}`}>{t("host.cal.open")}</Link>
                      )}
                      {event.kind === "VISIT" && (
                        <Link href={`/provider/visits/${event.id}`}>{t("host.cal.open")}</Link>
                      )}
                      {event.kind === "BLOCK" && (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => removeBlock(event)}
                        >
                          {t("block.remove")}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {notice && (
                <p role="status" className="avail-note">
                  {notice}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "hours" && (
        <div
          role="tabpanel"
          id="hcal-panel-hours"
          aria-labelledby="hcal-tab-hours"
          className="hcal-card"
        >
          {listingId ? (
            <WeeklyHoursEditor key={listingId} listingId={listingId} onSaved={reload} />
          ) : (
            <p className="avail-note" role="status">
              {t("host.cal.chooseListing")}
            </p>
          )}
        </div>
      )}

      {blockOpen && (
        <BlockDialog
          open
          listings={listings}
          initialListingId={listingId || undefined}
          initialDate={selected && selected >= today ? selected : addDays(today, 0)}
          onClose={() => setBlockOpen(false)}
          onAdded={() => {
            setNotice(t("block.added"));
            reload();
          }}
        />
      )}
    </div>
  );
}
