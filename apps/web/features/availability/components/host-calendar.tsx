"use client";

import { useAuth } from "@clerk/nextjs";
import { useMemo, useState } from "react";
import { localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { ErrorState, Skeleton } from "@/shared/ui/states/states";
import { buildAgendaDays } from "../agenda-days";
import { availabilityApi } from "../availability.api";
import {
  addDays,
  addMonths,
  monthOf,
  todayKey,
  type DateKey,
  type DayStatus,
  type MonthKey,
} from "../calendar-math";
import { useHostAgenda } from "../use-host-agenda";
import { AgendaEventList, type BlockEvent } from "./agenda-event-list";
import { BlockDialog } from "./block-dialog";
import { CalendarTabs, type CalendarTab } from "./calendar-tabs";
import { MonthCalendar } from "./month-calendar";
import { WeeklyHoursEditor } from "./weekly-hours-editor";

const LEGEND: DayStatus[] = ["AVAILABLE", "BOOKED", "BLOCKED", "PAST"];

/** Host → Calendar: month agenda of bookings, visits and blocks, quick blocking, and the weekly opening hours. */
export function HostCalendar() {
  const { t, lang } = useT();
  const locale = localeFor(lang);
  const { getToken } = useAuth();
  const [tab, setTab] = useState<CalendarTab>("calendar");
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [listingId, setListingId] = useState("");
  const [selected, setSelected] = useState<DateKey | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const { current, listings, reload } = useHostAgenda(month, listingId);
  const events = useMemo(() => current?.agenda?.events ?? [], [current]);
  const today = todayKey();

  const { days, byDate } = useMemo(
    () => buildAgendaDays(events, month, today),
    [events, month, today],
  );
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
  const dateLabel = (date: DateKey) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(
      new Date(`${date}T00:00:00Z`),
    );

  async function removeBlock(event: BlockEvent) {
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

      <CalendarTabs tab={tab} onChange={setTab} />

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
              <AgendaEventList
                events={selectedEvents}
                listingTitle={listingTitle}
                onRemoveBlock={removeBlock}
              />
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
